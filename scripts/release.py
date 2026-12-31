"""Prepare the signed APK and ZIP from Git. Publishing is opt-in."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import ssl
import subprocess
import tempfile
import zipfile


def run(*args):
    return subprocess.check_output(args, text=True).strip()


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def verify_signer(apksigner, apk):
    # Build Tools 37 changed the human-readable signer label. Use the actual
    # certificate returned by a successful signature verification instead.
    output = run(apksigner, "verify", "--print-certs-pem", apk)
    certs = re.findall(r"^-----BEGIN CERTIFICATE-----$.*?^-----END CERTIFICATE-----$",
                       output, re.MULTILINE | re.DOTALL)
    require(len(certs) == 1, f"Expected one APK signer certificate, found {len(certs)}")
    digest = hashlib.sha256(ssl.PEM_cert_to_DER_cert(certs[0])).hexdigest()
    fingerprint = "578e45f28129386346b9bc033dca9146eddbae4da33d780f0625b24263bd488a"
    require(digest == fingerprint, f"Unexpected APK signer SHA-256: {digest}")
    print(f"Verified APK signer SHA-256: {digest}", flush=True)


def prepare(folder):
    spec = json.loads(Path("release.json").read_text())
    version, source, downloads = (spec[k] for k in ("version", "source", "downloads"))
    require(re.fullmatch(r"[0-9]+\.[0-9]+(?:\.[0-9]+)?", version), "Invalid version")
    for sha in (source, downloads):
        require(re.fullmatch("[0-9a-f]{40}", sha), "Pin both commits by full SHA")
    subprocess.run(["git", "merge-base", "--is-ancestor", source, "HEAD"], check=True)
    subprocess.run(["git", "merge-base", "--is-ancestor", downloads,
                    f"refs/remotes/origin/downloads-v{version}"], check=True)
    gradle = run("git", "show", source + ":app/build.gradle")
    require(f"versionName '{version}'" in gradle, "Source version mismatch")

    sections = Path("CHANGELOG.md").read_text().split("\n## ")
    entries = [s for s in sections if s.startswith(version + " · ")]
    require(len(entries) == 1, "Expected one changelog entry")
    notes = entries[0].split("\n", 1)[1].strip()
    require(f"/tree/{source})" in notes and "**English**" in notes and "**Español**" in notes,
            "Check the source link and both languages in CHANGELOG.md")
    body = "Android test build · Versión de prueba para Android\n\n" + notes
    apk = folder / f"Proforma-{version}.apk"
    archive = folder / f"Proforma-Android-{version}.zip"
    for file in (apk, archive):
        file.write_bytes(subprocess.check_output(["git", "show", downloads + ":" + file.name]))
    with zipfile.ZipFile(archive) as z:
        require(z.namelist() == [apk.name] and z.read(apk.name) == apk.read_bytes(),
                "The ZIP must contain only the identical APK")

    sdk = Path(os.environ["ANDROID_HOME"]) / "build-tools"
    tools = sorted(p.parent for p in sdk.glob("*/apksigner") if re.fullmatch(r"\d+\.\d+\.\d+", p.parent.name))
    require(tools, "Install Android SDK build tools")
    verify_signer(tools[-1] / "apksigner", apk)
    package = run(tools[-1] / "aapt", "dump", "badging", apk).splitlines()[0]
    require("name='es.proforma.local'" in package and f"versionName='{version}'" in package,
            "Wrong package or APK version")
    assets = [apk, archive]
    digests = {f.name: "sha256:" + hashlib.sha256(f.read_bytes()).hexdigest() for f in assets}
    require(str(spec["versionCode"]).isdigit() and f"versionCode='{spec['versionCode']}'" in package,
            "Update versionCode differs from the APK")
    require("sha256:" + spec["sha256"] == digests[apk.name], "Update checksum mismatch")
    require(all(spec["notes"][lang].strip() for lang in ("en", "es")), "Missing update notes")
    require(len(Path("release.json").read_bytes()) <= 32768, "Update feed too large")
    print(package, digests, flush=True)
    return "v" + version, source, body, assets, digests


def publish(tag, source, body, assets, digests):
    repo = os.environ["GITHUB_REPOSITORY"]
    base = "repos/" + repo
    def api(path, *args):
        return json.loads(run("gh", "api", base + path, *args))

    require(repo == "spescarus/proforma-android" and not api("")["private"],
            "Expected the public Proforma repository")
    releases = json.loads(run("gh", "api", "--paginate", "--slurp", base + "/releases?per_page=100"))
    release = next((r for page in releases for r in page if r["tag_name"] == tag), None)
    if release is None:
        release = api("/releases", "-X", "POST", "-f", "tag_name=" + tag,
                      "-f", "target_commitish=" + source, "-f", "name=Proforma " + tag,
                      "-f", "body=" + body, "-F", "draft=true", "-F", "prerelease=true")
    path = "/releases/" + str(release["id"])
    if release["draft"]:
        require(release["target_commitish"] == source and release["body"] == body,
                "Existing draft differs. Review it before publishing.")
        existing = {a["name"] for a in release["assets"]}
        for asset in assets:
            if asset.name not in existing:
                run("gh", "release", "upload", tag, asset, "--repo", repo)
        release = api(path)
    actual = {a["name"]: a.get("digest") for a in release["assets"] if a["state"] == "uploaded"}
    require(actual == digests, "Remote asset verification failed")
    if release["draft"]:
        release = api(path, "-X", "PATCH", "-F", "draft=false", "-F", "prerelease=true")
    require(api("/commits/" + tag)["sha"] == source, "Tag does not match the source commit")
    print(release["html_url"])


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--publish", action="store_true")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        result = prepare(Path(temp))
        if args.publish:
            publish(*result)
        else:
            print(result[2])
