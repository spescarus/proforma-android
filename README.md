# Proforma for Android

Offline EUR quotes for Android 8.0 and newer with an up-to-date Android System WebView. The language switch changes the interface and PDF labels between Spanish and English. Descriptions stay in the language you type.

## Crear una oferta

1. Guarda tus datos y tu logotipo en **Mi perfil**.
2. En **Oferta**, elige un cliente o pulsa **+** para crear uno. Revisa número, fecha y proyecto.
3. Añade descripciones, cantidades y precios unitarios sin separadores de miles. Puedes usar coma o punto para los decimales.
4. Ajusta la validez y pulsa **Guardar PDF**. Elige la carpeta de destino. El documento es un presupuesto sin IVA, tasas ni permisos municipales. No es una factura.
5. Usa **Historial** para volver a exportar o copiar una oferta. Para otro trabajo pulsa **Nuevo** después de guardar.

## Create a quote

Save your details and optional logo in **My profile**. Pick a client or tap **+** to add one. Enter a quote number, date, optional project, descriptions, quantities and unit prices. Set validity (default 30 days), tap **Save PDF** and choose a destination. **History** lets you export again or copy a saved quote. Save before starting a new quote.

Amounts use integer hundredths and round each line half up to euro cents. Quantities must be positive. Prices may be zero. Enter up to seven integer digits and two decimals with a comma or point and no grouping. The maximum quote is €9,999,999,999.99. The net total excludes VAT, fees and municipal permits. A quote is not a final invoice.

## Data

The app requests no Internet permission. Drafts autosave in WebView local storage. Saving to history or initiating PDF export stores a snapshot with contact details. Changes create a new version on the next save. Deleting a client does not erase existing snapshots. Local storage is limited and clearing app data or uninstalling removes it. Keep exported PDFs separately. Your Android document provider controls storage of exported files.

## Build and verify

Open this directory in Android Studio with JDK 17, Android SDK 35 and Gradle 8.9. Run `./gradlew :app:assembleDebug` (Windows: `gradlew.bat :app:assembleDebug`). The output is `app/build/outputs/apk/debug/app-debug.apk`. Use a private release signing key for distribution and updates.

The Android Activity serves packaged assets in WebView and handles image selection and PDF export through the Android system picker. The interface and calculation logic live in `app/src/main/assets/app.js` and PDF rendering in `pdf.js`. Bundled jsPDF 4.2.1 and Liberation Sans licenses are included.

For an optional Linux UI smoke test run `npm install --no-save playwright`, `npx playwright install chromium`, then `node smoke.cjs`. Alternatively set CHROMIUM to the system Chromium executable. Check the PDFs in /tmp for the 3,400 + 8,176 example and carried totals. The test exercises the web interface, not the Android file picker.
