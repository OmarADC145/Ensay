# Omar · ENSAY V2 Reimagined para Windows

## Instalación o actualización de la versión de prueba

1. Descarga **ENSAY-Setup.exe**. La copia de revisión 2.0.0-preview.1 mide 402 866 965 bytes. Compárala con el [registro del paquete](records/reimagined.json). Puedes comprobar la huella con `Get-FileHash .\ENSAY-Setup.exe -Algorithm SHA256` en PowerShell. El valor esperado es `d29e1867a710e44059be20fdf9b704a9c04cab2ee5fb17815f2d12a8514c58bd`.
2. En Windows x64 deja al menos 1,5 GB libres además de la descarga. Si usabas la edición instalada, ciérrala primero y guarda una copia privada de `%LOCALAPPDATA%\Ensay`. Si usabas la versión de código fuente, conserva su carpeta .ensay. Esa carpeta no se migra automáticamente.
3. Para una instalación nueva, abre el EXE con tu cuenta normal y revisa la confirmación. No necesitas Node, VS Code, una terminal ni instalar Chromium. Si ya tienes desktop.2 con la misma clave, abre **Settings → Updates**, selecciona el archivo y revisa la versión antes de pulsar **Update and restart**. El botón de descarga pública requiere un canal publicado. Este paquete se entrega para revisión.
4. El instalador carece de certificado Authenticode. La firma interna protege el proceso de actualización. Si Windows lo bloquea, conserva las protecciones y guarda el mensaje exacto. En Linux no pudimos observar las alertas nativas.
5. Abre **ENSAY** desde Inicio. Cierra la ventana para salir. Los archivos que exportes se guardan en `%LOCALAPPDATA%\Ensay\exports`.

## Scenic Merge en tres pasos

1. Pega la dirección pública final que ve el cliente en **Website URL**. Marca **Remember domain after inspection** para recordar el dominio raíz tras una revisión correcta. Si la dirección incluye parámetros de seguimiento, comprueba la versión limpia antes de continuar.
2. Elige **Page + links → Start inspection**. Abre la observación de Pixel, Tab o Lens. Si aparece una contraseña o el contenido requiere JavaScript, la página queda sin verificar. No se hacen compras, inicios de sesión ni pruebas de carga.
3. Entra en **Run history → New run**. Debe repetir la misma página. El selector superior indica el destino. Para pasar a otro sitio, elige **Public website** y cambia la URL. Guarda el informe con **Save report** antes de salir.

**GoDaddy y Shopify.** Ninguno es necesario para revisar la web pública. Un TXT solo demuestra control DNS. Si decides crear uno, introduce en **Verify domain** la zona que administra GoDaddy y copia el nombre relativo y el valor por separado. Para comprobar metadatos en **Shopify & GitHub**, Shopify requiere su dirección permanente `nombre.myshopify.com` y un token de Admin API de una aplicación autorizada. No pegues claves en el campo de la web, en el chat ni en capturas. La compatibilidad con tu cuenta sigue pendiente.

## ZIP, equipo e IA

- **Import ZIP** acepta hasta 5 MiB. Un sitio estático necesita index.html. Un tema con layout/theme.liquid muestra un inventario. Pulsa **Use URL** para revisar la tienda visible. **Run ZIP again** vuelve a leer el archivo seleccionado en la sesión. Vuelve a seleccionarlo al cambiar el ZIP o reabrir la app.
- **Try demo → Explain with AI → Prepare model → Explain now** prueba la explicación local con el error del pedido. Repite sin internet. La IA recomienda una guía y enlaza el evento. Las mediciones deciden el resultado.
- **Low power** usa un agente a la vez. En una app web de desarrollo desechable conectada con permiso, **Scenario Studio → Test audience → 3 profiles · Auto → Run app swarm** repite la misma tarea en tres sesiones. Abre cada una para ver sus pruebas. La opción avanzada todavía requiere el servidor de desarrollo de esa app.
- Si actualizas, abre un proyecto anterior, revisa la misma captura y confirma el proveedor de IA. Comprueba también que cancelar una revisión detiene la actividad. Si falla, registra versión, paso y mensaje sin datos privados.

Antes del lanzamiento faltan la prueba del instalador en Windows limpio, la actualización nativa con credenciales sintéticas, la validación autorizada de la tienda y las decisiones del propietario sobre firma, distribución y publicación. El [checklist](LAUNCH.md) separa esas decisiones.

## Alternativa desde el código fuente

1. Cierra la versión anterior con **Ctrl+C**. Si ya tienes proyectos, copia la carpeta completa `.ensay` a una ubicación privada mientras el servidor está cerrado.
2. Instala [Node.js 24 LTS](https://nodejs.org/) con npm, versión 24.15 o posterior. Usa una cuenta normal de Windows.
3. Descarga el ZIP de revisión y pulsa **Extraer todo**. Abre la carpeta que contiene `setup.mjs`. No ejecutes archivos desde dentro del ZIP.
4. Haz doble clic en **Start-Ensay.cmd**. Es un lanzador de código fuente en pruebas. Si Windows bloquea su ejecución, conserva las protecciones del sistema. Para usar el método de terminal con el código que hayas revisado, abre Símbolo del sistema en esa carpeta y ejecuta `node setup.mjs`.
5. La primera instalación necesita internet para los paquetes y Chromium. Espera los cuatro pasos y abre la dirección indicada, normalmente **http://127.0.0.1:3000**. Mantén la ventana abierta.
6. Si faltan archivos, comprueba la extracción. Para diagnosticar el navegador usa `node setup.mjs --doctor`. Para reinstalar dependencias y reconstruir, cierra el servidor y ejecuta `node setup.mjs --repair` con internet. Si el puerto está ocupado, cierra la instancia anterior.

## Controles adicionales para el código fuente

- [ ] **Inicio.** Verifica que aparece **What should we test?** sin pedir cuenta, DNS, VS Code, Shopify CLI, modelo ni clave.
- [ ] **Tienda de prueba autorizada.** Usa la dirección pública que ve el cliente. Elige **Page review → Start inspection**. Revisa dominio final, tiempo hasta las cabeceras, tamaño y anchos de 390 y 1280 px. Compara con tu navegador. Los scripts, pagos y sesiones privadas quedan fuera. Si existe una contraseña o restricción, comprueba el aviso y detente. Necesitamos también una página de prueba realmente pública para dar por verificado el recorrido.
- [ ] **Resultados.** En **Page + links**, revisa los enlaces muestreados y guarda el JSON con **Save report**. Revisa las rutas antes de compartirlo. Si hay un fallo de accesibilidad, pulsa **Recheck** en la misma página. Un resultado sin evidencia suficiente debe quedar sin confirmar.
- [ ] **Cancelación y acceso.** Cancela una revisión en curso con **Stop**. Inicia otra. Comprueba que un destino privado como `https://127.0.0.1` se rechaza. No cambies registros DNS ni introduzcas tokens.
- [ ] **Demo sin conexión.** Usa **Run checkout flow** en el proyecto de demostración. Espera el fallo de pedido, abre Time Machine y exporta el archivo .proof. Revisa el cambio, aplica la corrección de la demo, repite el mismo escenario y compara los resultados. Esta corrección solo afecta al laboratorio.
- [ ] **Reinicio.** Crea un proyecto, detén ENSAY con **Ctrl+C** y vuelve a abrirlo desde la misma carpeta. Comprueba que se conserva el proyecto y el historial de la demo. El informe de una URL pública solo se conserva si lo guardas aparte.

Anota la versión de Windows, el navegador, el commit, el resultado de cada paso y el primer error, sin credenciales ni datos personales. Si una prueba falla, conserva el repositorio privado y el PR en borrador. La [lista de publicación](LAUNCH.md) requiere decisiones separadas sobre revisión, integración, visibilidad, CI pública, web y versión. No hay publicación automática.

## Desinstalar la copia de código fuente

Cierra ENSAY, guarda la copia de seguridad si quieres conservar el historial y elimina únicamente la carpeta extraída de ENSAY. Los informes descargados y la caché compartida de Playwright quedan fuera de esa carpeta. No borres herramientas o cachés que usen otros proyectos.
