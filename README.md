# proforma-android

[Version history and downloads · Historial de versiones y descargas](CHANGELOG.md)

Offline EUR quotes for Android 8.0 and newer with an up-to-date Android System WebView. The language switch changes the interface and PDF labels between Spanish and English. Descriptions stay in the language you type.

## Crear una oferta

1. Guarda tus datos y tu logotipo en **Mi perfil**.
2. En **Oferta**, elige un cliente o pulsa **+** para crear uno. Pulsa **Nombre y teléfono** y elige el número que quieras guardar en la agenda de Android. Se rellenarán ambos campos. **Solo el nombre** conserva el teléfono actual. Revisa número, fecha y proyecto.
3. Añade descripciones, cantidades y precios unitarios sin separadores de miles. Puedes usar coma o punto para los decimales.
4. Ajusta la validez y pulsa **Ver y compartir PDF**. Revisa las páginas y usa **Guardar PDF**, **WhatsApp**, **Correo electrónico** o **Compartir**. Confirma el destinatario y el envío en la aplicación que elijas. El documento es un presupuesto sin IVA, tasas ni permisos municipales. No es una factura.
5. Usa **Historial** para volver a exportar o copiar una oferta. Para otro trabajo pulsa **Nuevo** después de guardar.

## Create a quote

Save your details and optional logo in **My profile**. Pick a client or tap **+** to add one. **Name and phone** opens the Android phone number picker. Choose the desired number when a contact has several. Review both fields before saving. **Name only** leaves the existing phone field unchanged. Enter a quote number, date, optional project, descriptions, quantities and unit prices. Set validity (default 30 days), tap **View and share PDF** and review each page. Choose **Save PDF**, **WhatsApp**, **Email** or **Share**. Verify the recipient before sending from the chosen app. Email can prefill the address saved for this client. **History** lets you export again or copy a saved quote. Save before starting a new quote.

Amounts use integer hundredths and round each line half up to euro cents. Quantities must be positive. Prices may be zero. Enter up to seven integer digits and two decimals with a comma or point and no grouping. The maximum quote is €9,999,999,999.99. The net total excludes VAT, fees and municipal permits. A quote is not a final invoice.

## Data

The app uses Internet access for updates and requests no address book permission. Android grants temporary access to the chosen contact. Preview creates a private cached PDF. Only the selected receiving app gets temporary read access when sharing. The app removes cached PDFs older than 24 hours on the next launch. Drafts autosave in WebView local storage. Saving to history or initiating PDF export stores a snapshot with contact details. Changes create a new version on the next save. Deleting a client does not erase existing snapshots. Local storage is limited and clearing app data or uninstalling removes it. Keep exported PDFs separately. Your Android document provider controls storage of exported files.

## Actualizaciones · Updates

Instala la versión 1.3 sobre la anterior sin desinstalarla. En **Mi perfil → Actualizaciones**, puedes activar o desactivar las comprobaciones automáticas y pulsar **Buscar actualizaciones**. Revisa las novedades y pulsa **Descargar**. Si Android lo pide, permite la instalación desde Proforma, vuelve a la aplicación y confirma la actualización.

Install 1.3 over the existing app. Uninstalling clears saved data. **My profile → Updates** includes a manual check and an automatic check toggle. With automatic checks on, opening or resuming Proforma checks GitHub after six hours since the last successful check. Failed checks can retry after 15 minutes. There is no background polling. Tap **Download** to accept a newer version and confirm installation in Android. If Android asks, allow installs from Proforma and return to the app.

The native updater fetches the public release.json on main, then downloads the APK from the pinned downloads commit after approval. No GitHub account is needed. GitHub receives normal network request information. Contact details and quotes stay local unless you export or share them. The WebView still blocks network loads. The installer receives a read-only URI after the checksum, package, higher version code, version name and signing certificate match. Compatible updates must use the original signing key. Never commit that key.

## Build and verify

Open this directory in Android Studio with JDK 17, Android SDK 35 and Gradle 8.9. Run `./gradlew :app:assembleDebug` (Windows: `gradlew.bat :app:assembleDebug`). The output is `app/build/outputs/apk/debug/app-debug.apk`. Use a private release signing key for distribution and updates.

The Android Activity serves packaged assets in WebView and handles image selection and PDF export through the Android system picker. The interface and calculation logic live in `app/src/main/assets/app.js` and PDF rendering in `pdf.js`. Bundled jsPDF 4.2.1 and Liberation Sans licenses are included.

For an optional Linux UI smoke test install Poppler (pdftoppm), then run `npm install --no-save playwright`, `npx playwright install chromium`, then `node smoke.cjs`. Alternatively set CHROMIUM to the system Chromium executable. Check the PDFs in /tmp for the 3,400 + 8,176 example and carried totals. The test uses a simulated Android bridge and renders actual PDF data with Poppler. On a device test the contact picker (choose the second of two numbers, cancel, and try name only), the Android renderer, export and PDF attachment handling in each destination app.

To test the update feed logic with a JDK, run these commands from the repository root.

```sh
javac -d build/tests app/src/main/java/es/proforma/local/UpdateFeed.java tests/UpdateFeedTest.java
java -cp build/tests es.proforma.local.UpdateFeedTest
```

On an Android device check the manual and automatic paths, offline startup, declining a download, denying install permission, and installing a newer signed APK while keeping client data.

## Publish an Android test release

[GitHub Releases](https://github.com/spescarus/proforma-android/releases) lists published versions. The workflow publishes signed files from Git without access to the signing key.

1. Add the bilingual entry to CHANGELOG.md, including the full source commit link. Push the signed APK and its single-file ZIP to `downloads-vX.Y`, following the 1.2 naming convention.
2. Update `release.json` with the version, increasing versionCode, full source and download commit IDs, APK SHA-256 and English and Spanish notes. Fetch the download branch before testing. With a full clone, Android SDK build tools and ANDROID_HOME set, run `python3 scripts/release.py` to check the files locally.
3. Pushing release.json to main immediately offers the update to installed clients independently of Actions. Pushing that file or the release workflow to main runs **Publish Android test release**. You can also run it from Actions on main. The job checks the test signing certificate, package, version and ZIP, then uploads both assets to a draft. It verifies GitHub's file digests before publishing the prerelease. Reruns check existing assets without replacing them.

The version tag points to the app source commit. If an upload stops, check the draft and rerun the job to resume missing uploads. A mismatched file or draft requires manual review.
