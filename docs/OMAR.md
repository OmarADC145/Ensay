# Prueba de aceptación de ENSAY en Windows

Esta copia sigue en revisión privada. El objetivo es que puedas distinguir un resultado medido, una página que ENSAY no pudo leer y una corrección confirmada en una copia.

## Instalador de Windows x64 · revisión privada

**Para usar ENSAY directamente**, descarga solo el archivo ENSAY-Setup.exe de desktop.2. La prueba opcional de actualización requiere empezar en desktop.1 con un perfil de Windows de prueba distinto y limpio. No intentes degradar una instalación más nueva.

1. Comprueba que el archivo final tenga 402 850 722 bytes. El SHA-256 es `11b19e6dcc7b11662c71562100c069428be31d06aafeadfed2cff4959dcd5c07`. Puedes comprobarlo con una herramienta de hashes de confianza o, opcionalmente, en PowerShell desde la carpeta de descarga con `Get-FileHash .\ENSAY-Setup.exe -Algorithm SHA256`. Compara el resultado con [el registro privado](records/desktop.json).
2. Deja 1,5 GB libres además del espacio de la descarga. Con una cuenta normal abre el archivo, confirma la instalación y espera a que se abra ENSAY. Incluye Node, Chromium y el modelo. No necesitas extraer archivos ni instalar herramientas. El instalador carece de firma Authenticode. Si Windows lo impide, conserva sus protecciones y anota el aviso exacto.
3. Pulsa **Try demo** y espera el rechazo del pedido con HTTP 422. Pulsa **Explicar con IA** o **Explain with AI → Prepare model → Explain now**. Comprueba que cita un evento, que al pulsarlo ves la evidencia y que sugiere revisar el campo sku. La interfaz y las explicaciones están principalmente en inglés. Repite sin conexión. Abre **Export proof** y espera el aviso de guardado.
4. Pega `%LOCALAPPDATA%\Ensay\exports` en la barra de direcciones del Explorador para encontrar el .proof de desktop.2. Cierra la ventana y abre **Inicio → ENSAY**. Verifica que conservas el historial, el modelo y la exportación. La aplicación de escritorio usa datos propios, separados de cualquier instalación desde código fuente.
5. En **Import ZIP**, prueba un sitio estático con index.html y CSS. Límite de 5 MiB comprimidos, 10 MiB declarados y 128 entradas. No ejecuta los scripts ni compila proyectos. Para Liquid usa la URL pública o exporta el HTML ya renderizado. Prueba también una URL pública autorizada. La inspección excluye cuentas, compras, pagos y flujos JavaScript.
6. **Solo si tienes acceso autorizado y aceptas los posibles cargos**, abre **Settings → AI · Local or API → API**. La prueba de conexión de OpenAI ya implica una petición. Comprueba con una clave de prueba que se guarda en el Administrador de credenciales de Windows, que se conserva tras reiniciar y que la explicación pide consentimiento antes del envío. Comprueba **Disconnect API** y revoca la clave en el proveedor. Elige **Local** para volver a la ruta sin cargos. No envíes claves por el chat.

### Ensayo nativo A → B

En un perfil limpio, comienza con [desktop.1](records/desktop-A.json). Guarda un proyecto y el fallo de la demo en el historial. Abre el modelo, prepara la copia local y selecciona una preferencia distinta. Espera el fin de la inspección. Abre **Settings → Updates → Choose installer** y elige el archivo desktop.2 ya comprobado. Confirma la versión y sus cambios. Pulsa **Update and restart**. Comprueba que vuelve la misma ejecución, que la captura coincide, que la preferencia se mantiene y que puedes guardar el .proof de forma permanente. La descarga pública desde GitHub sigue pendiente mientras el canal permanezca privado. No hace falta ningún token de GitHub.

Antes de desinstalar, cierra ENSAY y guarda una copia privada de data, profile y exports en `%LOCALAPPDATA%\Ensay`. Desconecta las claves y revócalas antes de eliminar la carpeta de instalación y el acceso directo de Inicio. La copia backup también puede contener datos históricos. La clave de firma de esta prueba es temporal. Para lanzar el canal definitivo, primero hay que preparar un instalador con una clave protegida por el propietario y validar el canal.

## Alternativa desde el código fuente

1. Cierra la versión anterior con **Ctrl+C**. Si ya tienes proyectos, copia la carpeta completa `.ensay` a una ubicación privada mientras el servidor está cerrado.
2. Instala [Node.js 24 LTS](https://nodejs.org/) con npm, versión 24.15 o posterior. Usa una cuenta normal de Windows.
3. Descarga el ZIP de revisión y pulsa **Extraer todo**. Abre la carpeta que contiene `setup.mjs`. No ejecutes archivos desde dentro del ZIP.
4. Haz doble clic en **Start-Ensay.cmd**. Es un lanzador de código fuente en pruebas. Si Windows bloquea su ejecución, conserva las protecciones del sistema. Para usar el método de terminal con el código que hayas revisado, abre Símbolo del sistema en esa carpeta y ejecuta `node setup.mjs`.
5. La primera instalación necesita internet para los paquetes y Chromium. Espera los cuatro pasos y abre la dirección indicada, normalmente **http://127.0.0.1:3000**. Mantén la ventana abierta.
6. Si faltan archivos, comprueba la extracción. Para diagnosticar el navegador usa `node setup.mjs --doctor`. Para reinstalar dependencias y reconstruir, cierra el servidor y ejecuta `node setup.mjs --repair` con internet. Si el puerto está ocupado, cierra la instancia anterior.

## Controles adicionales para el código fuente

- [ ] **Inicio.** Verifica que aparece **Check a website** sin pedir cuenta, DNS, VS Code, Shopify CLI, modelo ni clave.
- [ ] **Tienda de prueba autorizada.** Usa la dirección pública que ve el cliente. Elige **Page review → Start inspection**. Revisa dominio final, tiempo hasta las cabeceras, tamaño y anchos de 390 y 1280 px. Compara con tu navegador. Los scripts, pagos y sesiones privadas quedan fuera. Si existe una contraseña o restricción, comprueba el aviso y detente. Necesitamos también una página de prueba realmente pública para dar por verificado el recorrido.
- [ ] **Resultados.** En **Page + links**, revisa los enlaces muestreados y guarda el JSON con **Save report**. Revisa las rutas antes de compartirlo. Si hay un fallo de accesibilidad, pulsa **Recheck** en la misma página. Un resultado sin evidencia suficiente debe quedar sin confirmar.
- [ ] **Cancelación y acceso.** Cancela una revisión en curso con **Stop**. Inicia otra. Comprueba que un destino privado como `https://127.0.0.1` se rechaza. No cambies registros DNS ni introduzcas tokens.
- [ ] **Demo sin conexión.** Usa **Run checkout flow** en el proyecto de demostración. Espera el fallo de pedido, abre Time Machine y exporta el archivo .proof. Revisa el cambio, aplica la corrección de la demo, repite el mismo escenario y compara los resultados. Esta corrección solo afecta al laboratorio.
- [ ] **Reinicio.** Crea un proyecto, detén ENSAY con **Ctrl+C** y vuelve a abrirlo desde la misma carpeta. Comprueba que se conserva el proyecto y el historial de la demo. El informe de una URL pública solo se conserva si lo guardas aparte.

Anota la versión de Windows, el navegador, el commit, el resultado de cada paso y el primer error, sin credenciales ni datos personales. Si una prueba falla, conserva el repositorio privado y el PR en borrador. La [lista de publicación](LAUNCH.md) requiere decisiones separadas sobre revisión, integración, visibilidad, CI pública, web y versión. No hay publicación automática.

## Desinstalar la copia de código fuente

Cierra ENSAY, guarda la copia de seguridad si quieres conservar el historial y elimina únicamente la carpeta extraída de ENSAY. Los informes descargados y la caché compartida de Playwright quedan fuera de esa carpeta. No borres herramientas o cachés que usen otros proyectos.
