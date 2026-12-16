# Prueba de aceptación de ENSAY en Windows

Esta copia sigue en revisión privada. El objetivo es que puedas distinguir un resultado medido, una página que ENSAY no pudo leer y una corrección confirmada en una copia.

## Instalar una vez

1. Cierra la versión anterior con **Ctrl+C**. Si ya tienes proyectos, copia la carpeta completa `.ensay` a una ubicación privada mientras el servidor está cerrado.
2. Instala [Node.js 24 LTS](https://nodejs.org/) con npm, versión 24.15 o posterior. Usa una cuenta normal de Windows.
3. Descarga el ZIP de revisión y pulsa **Extraer todo**. Abre la carpeta que contiene `setup.mjs`. No ejecutes archivos desde dentro del ZIP.
4. Haz doble clic en **Start-Ensay.cmd**. Es un lanzador de código fuente en pruebas. Si Windows bloquea su ejecución, conserva las protecciones del sistema. Para usar el método de terminal con el código que hayas revisado, abre Símbolo del sistema en esa carpeta y ejecuta `node setup.mjs`.
5. La primera instalación necesita internet para los paquetes y Chromium. Espera los cuatro pasos y abre la dirección indicada, normalmente **http://127.0.0.1:3000**. Mantén la ventana abierta.
6. Si faltan archivos, comprueba la extracción. Para diagnosticar el navegador usa `node setup.mjs --doctor`. Para reinstalar dependencias y reconstruir, cierra el servidor y ejecuta `node setup.mjs --repair` con internet. Si el puerto está ocupado, cierra la instancia anterior.

## Seis comprobaciones antes de aprobar

- [ ] **Inicio.** Verifica que aparece **Check a website** sin pedir cuenta, DNS, VS Code, Shopify CLI, modelo ni clave.
- [ ] **Tienda de prueba autorizada.** Usa la dirección pública que ve el cliente. Elige **Page review → Start inspection**. Revisa dominio final, tiempo hasta las cabeceras, tamaño y anchos de 390 y 1280 px. Compara con tu navegador. Los scripts, pagos y sesiones privadas quedan fuera. Si existe una contraseña o restricción, comprueba el aviso y detente. Necesitamos también una página de prueba realmente pública para dar por verificado el recorrido.
- [ ] **Resultados.** En **Page + links**, revisa los enlaces muestreados y guarda el JSON con **Save report**. Revisa las rutas antes de compartirlo. Si hay un fallo de accesibilidad, pulsa **Recheck** en la misma página. Un resultado sin evidencia suficiente debe quedar sin confirmar.
- [ ] **Cancelación y acceso.** Cancela una revisión en curso con **Stop**. Inicia otra. Comprueba que un destino privado como `https://127.0.0.1` se rechaza. No cambies registros DNS ni introduzcas tokens.
- [ ] **Demo sin conexión.** Usa **Run checkout flow** en el proyecto de demostración. Espera el fallo de pedido, abre Time Machine y exporta el archivo .proof. Revisa el cambio, aplica la corrección de la demo, repite el mismo escenario y compara los resultados. Esta corrección solo afecta al laboratorio.
- [ ] **Reinicio.** Crea un proyecto, detén ENSAY con **Ctrl+C** y vuelve a abrirlo desde la misma carpeta. Comprueba que se conserva el proyecto y el historial de la demo. El informe de una URL pública solo se conserva si lo guardas aparte.

Anota la versión de Windows, el navegador, el commit, el resultado de cada paso y el primer error, sin credenciales ni datos personales. Si una prueba falla, conserva el repositorio privado y el PR en borrador. La [lista de publicación](LAUNCH.md) requiere decisiones separadas sobre revisión, integración, visibilidad, CI pública, web y versión. No hay publicación automática.

## Desinstalar

Cierra ENSAY, guarda la copia de seguridad si quieres conservar el historial y elimina únicamente la carpeta extraída de ENSAY. Los informes descargados y la caché compartida de Playwright quedan fuera de esa carpeta. No borres herramientas o cachés que usen otros proyectos.
