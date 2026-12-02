# Panel privado de Gama & Talla · etapas 15A, 15B, 16, 17, 18, 19, 20, 21, 22, 23, 24 y 26

Ingreso con correo y contraseña, tablero del catálogo, **gestión de la disponibilidad de las tallas**
(15B), **administración del catálogo** (16): zapatillas, colores, precios, tallas y fotografías WebP,
y (17) **público obligatorio con Unisex, historial de cambios, exportación a CSV y respaldo
restaurable**.

## Rediseño de «Agregar zapatilla» e «Importar desde WhatsApp»

Mismo lenguaje que el panel (papel, superficies blancas, tinta y cobalto como acento; tipografía Archivo), solo en
estos dos diálogos. Es una herramienta de uso diario: movimiento mínimo (respuesta al pulsar y cambios de color de
160 ms; nada con `prefers-reduced-motion`). Cambia la presentación y la navegación; los datos, cálculos, permisos y
reglas son los de siempre.

- **Apertura:** al entrar, al volver, con «Empezar otro lote», al continuar un borrador y al volver desde la lista de
  borradores se ve la vista **Importar** arriba, con el foco en el título: no se abre el teclado del celular ni se salta
  a una ficha. El lote y sus decisiones se conservan. Los desplazamientos expresos siguen igual (ver en el lote, ver
  pendientes, ir a una ficha o color, errores) y al editar se conserva el lugar.
- **Vistas** (en la cabecera): **Importar · Revisar · Lote · Novedades**, una a la vez, con la actual marcada
  (`aria-current="page"`) y recuentos. Cada vista recuerda su posición. Es presentación: todo el lote sigue en el
  estado y en la página (lo que no se ve cuenta igual para validar, guardar y respaldar; lo escrito ya está guardado
  en el lote al escribir). Los recorridos que llevan a otra zona cambian de vista: abrir el chat, el PDF o el pegado
  → Revisar; una ficha, un color, «Escribir una ficha a mano», «Ver en el lote», crear desde el pegado o el PDF, un
  error → Lote; «Comparar con mi inventario» y «Ver en Novedades» → Novedades; cerrar el chat, el PDF o el pegado →
  Importar, con el foco en su botón. Añadir desde el chat no cambia de vista (lo dice la barra, con «Ver en el lote»).
- **Importar:** fuentes (chat, PDF, pegar), escribir a mano, continuar un borrador, comparar con el inventario y el
  perfil del proveedor. **Revisar:** chat, PDF y pegado, con asociaciones, modelos, filtros y selección (sin nada que
  revisar, lo dice y lleva a Importar). **Lote:** resumen, ajustes, fotos por lote, fichas y guardado. **Novedades:**
  la comparación y sus acciones de siempre.
- **Recuentos:** «Guardar lote como oculto (N)» cuenta las fichas con contenido; la ficha vacía de trabajo no cuenta (un
  lote vacío muestra «Guardar lote como oculto», sin número). El proceso de guardado y sus validaciones no cambian.
- **Zona de acciones** (abajo, una sola): en Revisar, la barra del chat (estado en una línea, «Seleccionar todo», la
  acción principal con su cantidad y, en pantallas estrechas, «Más acciones (N)»: un menú con quitar o eliminar la
  selección, deshacer, ver pendientes y ver en el lote; en escritorio esas acciones van en línea). En Lote y Novedades
  la barra del chat no ocupa sitio y lo principal es «Guardar». Etiquetas visibles breves en celular («Seleccionar
  todo», «Añadir listas (N)», «Guardar (N)» desde la etapa 24); el nombre accesible es el completo («Seleccionar todo: N
  publicaciones de esta vista», que siguen siendo todas las de la vista filtrada, también las no pintadas). Los avisos
  rutinarios se ven en una línea con «Ver aviso» (etapa 24; antes «Ver todo»); los que piden decidir, enteros.
- **Colores (etapa 24):** en la ficha del lote y en el editor, **todos los colores a la vista**, uno debajo de otro,
  cada uno con su tarjeta completa que empieza por lo principal: foto principal, nombre, precio y tallas (sin elegir
  miniaturas ni abrir nada). Galerías, orden, disponibilidad, precios y acciones siguen en la tarjeta. Un error lleva
  a la vista, la ficha, el color y el campo. Ver «Una ficha activa» más abajo.
- **Revisión:** cada publicación distingue a la vista **seleccionada** (para gestionar), **incluida** (para añadir) y
  **en el lote**. Explicaciones extensas y textos originales en desplegables; en celular, vistas, días y filtros son
  botones compactos repartidos en las líneas que hagan falta (todos a la vista, ninguno fuera de la pantalla).
- **Editor:** «Datos generales», «Colores, fotos, precios y tallas» y «Publicación y duración»; en escritorio, un
  resumen de la zapatilla al lado; los colores, todos a la vista como tarjetas (etapa 24).

**Dónde queda cada función** (para comprobar que no falta ninguna):

| Función | Antes | Ahora |
| --- | --- | --- |
| Importar chat (ZIP, carpeta, TXT), catálogo PDF, pegar varias | Botones arriba | Vista Importar: tarjetas (mismos identificadores) |
| Perfil del proveedor | Bajo los botones | Vista Importar, al final |
| Borradores, exportar respaldo | Cabecera | Cabecera y vista Importar («Continuar un borrador») |
| Revisión del chat, PDF y pegado (periodo, vistas, proveedor, propuestas, modelos, equivalencias, excluidos) | Seguido, antes de las fichas | Vista Revisar |
| Seleccionar todo / Añadir al lote / Añadir seleccionadas listas | Barra del pie (varias filas) | Barra del pie en Revisar, a la vista |
| Quitar o eliminar la selección, deshacer, ver pendientes, ver en el lote | Barra del pie | Barra: en línea (escritorio) o «Más acciones» (celular) |
| Ajustes para varias fichas, fotos por lote, fichas | Seguido | Vista Lote (etapa 24: «Una ficha» con pie «‹ 8 · Ficha 9 · 10 ›» y «Más fichas», o «Todas las fichas» en tarjetas) |
| Colores de una ficha / del editor | Todos abiertos | Etapa 24: todos a la vista como tarjetas (foto, nombre, precio y tallas arriba) |
| Sugerir colores | — | Etapa 24: vista Lote, «Sugerir colores» (plegable) |
| Guardar lote como oculto | Pie | Pie (principal en Lote; cuenta fichas con contenido) |
| Novedades y diferencias (comparar, decidir, aplicar, memoria) | Sección antes de las fichas | Vista Novedades (también desde «Comparar con mi inventario») |
| Avisos | Pie, enteros | Pie, compactos con «Ver aviso» (los que piden decidir, enteros; sin aviso, sin fila) |
| Editor: datos, colores, plazo | Datos, plazo, colores | Datos, colores, publicación y duración; resumen en escritorio |

## Etapa 26 · «Leer una captura» (en «Escribir una ficha a mano»)

En cada publicación de una ficha, **Leer una captura** abre una ventana: elegir una captura de pantalla (galería o
archivos; PNG, JPEG o WebP, hasta 15 MB y 40 megapíxeles) → leer su texto y proponer el recorte de la foto → revisar
→ **Usar en esta ficha**. Código: `admin/leer-captura.js`; lo aplica `aplicarCaptura` de `admin/importador.js`.

- **OCR local.** Tesseract.js 7.0.0 con su núcleo WebAssembly 7.0.0 (solo LSTM) y el modelo español 4.0.0_best_int, todo en
  `admin/vendor/` con licencias y notas de origen. Se carga al leer la primera captura, en un trabajador del propio panel
  (sin `blob:` ni CDN, sin caché en IndexedDB); se termina al cerrar la ventana o con **Detener**. La captura no sale del
  navegador. La CSP del panel no cambió.
- **Foto y mensaje.** El marco de la aplicación (un color plano alrededor de la foto) se detecta en una copia reducida: el
  mensaje se lee fuera de la foto; dentro solo se busca una etiqueta de referencia («Ref1495»), que nunca se toma como el
  principio del mensaje. Los restos de emojis y controles se quitan de los extremos de cada línea.
- **Datos.** Los extrae el lector de siempre (`texto-proveedor.js`) del texto reconocido, que se puede corregir en la
  ventana. Lo vacío se completa; lo que ya tiene la ficha se conserva salvo «Usar lo leído» (se muestran los dos valores);
  lo que la captura no trae no se borra. Un precio con condición («precio al por mayor») no se toma solo como el del
  proveedor (casilla expresa) y el de venta nunca sale de él. La referencia leída va a **Referencia del proveedor** de la
  ficha (se guarda en `referencia_proveedor`, privada).
- **Recorte.** Se propone el rectángulo de la foto (par completo, en su proporción, sin el mensaje); se ajusta con
  tiradores de 44 px o con un control por borde, con vista previa. Se recorta del original (orientación corregida, sin
  filtros) y entra por `fotos.js` como cualquier foto. No se acepta un recorte que es la captura entera ni uno por debajo
  del lado mínimo de `fotos.js`. Si se detecta texto dentro del recorte **solo se avisa** («El recorte podría incluir
  texto. Revisa la vista previa antes de usarlo»): los logos, las etiquetas y las palabras impresas en la zapatilla o en
  su caja son parte legítima de la foto, y la imagen nunca se retoca. «No añadir la foto» usa solo los datos.
- **Protecciones.** Turno y contexto (lote, ficha, color, perfil del proveedor, sesión): una lectura tardía o detenida no
  entrega nada; si la ficha cambió mientras se revisaba, no se aplica sin volver a revisar; un doble clic aplica una vez;
  mientras se guarda el lote, «Usar en esta ficha» espera. Cancelar o Escape no cambia nada.
- **Borrador.** La captura original queda en el borrador local (clase «original», también en el respaldo exportado) para
  **Volver a recortar**, que sustituye la foto de esa captura si aún no se subió. Nunca se sube a Supabase.
- **Corrección (captura de Karl Lagerfeld).** Una foto oscura (zapatillas negras casi del color del marco) se detectaba
  solo en parte: la mitad de arriba se leía como mensaje («EX» al principio) y sus «líneas» falsas caían dentro de la foto,
  así que un recorte correcto se rechazaba. Ahora la foto es la mayor región conexa que no es marco (el marco se rellena
  desde el borde con su color plano). Los emojis se quitan del mensaje antes de leer («dama🌸» ya no es «damage») y la caja
  de cada línea es la de las palabras que quedan.
  «Karl Lagerfeld» está en el diccionario de marcas. Si «Usar en esta ficha» no puede aplicar, el botón aparece desactivado
  y el motivo va en el pie, junto a él, con «Ajustar el recorte» y «No añadir la foto».
- **Cierre de la guía (tienda).** Los títulos ocultos (`caption.sr-only`) de las tablas de la guía son absolutos: sin un
  contexto propio se referían a `.modal-caja`, desbordaban el panel entero y «Ver también las guías del proveedor» sacaba
  de la pantalla la cabecera y su «X». `.guia-cuerpo` lleva `position: relative` y los mantiene dentro del cuerpo
  desplazable (`styles.css`). Los textos accesibles, las tablas y el diseño no cambian.
- **Texto de color (corrección 2).** El color NO basta para quitar una región: un mensaje en azul, rojo, verde u otro color
  es información (marca, modelo, tallas, precio) y se lee entero. Una región solo es un adorno si es de color, casi
  cuadrada y además un dibujo: con varios tonos en su interior (los emojis sombreados) o mucho más alta que las letras de su
  línea (un emoji plano). Una letra de cualquier color es de un solo tono y de la altura de las demás: se conserva. Ante la
  duda se conserva. Pruebas con OCR real en blanco, azul, rojo, verde, magenta, amarillo y mezclado, con y sin emojis.
- **Limitaciones conocidas.** Es OCR: textos pequeños, borrosos, cursivas raras o fondos con textura pueden leerse mal o
  no leerse; por eso todo se revisa antes de usarlo. Capturas sin marco plano (una foto suelta) dan un recorte dudoso que
  hay que ajustar. Solo español.

Pruebas: `tests/etapa26/` (OCR real; la captura real del proveedor se lee de `GT_CAPTURA_ONCLOUD` y no está en el
repositorio, ni la de Karl Lagerfeld, `GT_CAPTURA_KARL`; las demás capturas son ficticias y se generan en la prueba). Solo contra 8770 y el Supabase local.

## Etapa 24 · Colores, navegación del lote, desplazamiento, «Cambiar estado» y avisos

### Sugerir colores

En la vista **Lote**, el plegable **«Sugerir colores»** busca un nombre para cada color de **la ficha actual** o de
**las fichas que elijas** (casillas; «Elegir todas» / «Ninguna»). La interfaz lo dice: «Solo se busca en ellas; las
demás no se tocan». Las fichas guardadas no se tocan. **El alcance manda en todo:** lo que se ve, lo que se cuenta,
«Elegir todas las sugerencias», «Quitar la elección» y «Aplicar elegidas» se limitan a las fichas del alcance ACTUAL.
Las propuestas de otras fichas (de una búsqueda anterior) se conservan, pero no se muestran ni se aplican hasta volver a
incluirlas («Hay propuestas de N fichas fuera del alcance actual»).

Para cada color, en este orden, y diciendo siempre de dónde sale:

1. **«Escrito en el mensaje del proveedor»**: el color que lee el lector de siempre (`texto-proveedor.js`).
2. **«Confirmado antes con <proveedor> para esta misma foto»**: un nombre que ya confirmaste para EXACTAMENTE la misma fotografía (su
   huella SHA-256) con el mismo proveedor estable. Si para esa foto hay dos nombres distintos (por ejemplo, tras importar
   una memoria), queda **«Por revisar»** con «Usar «X»» para cada uno: no se elige ninguno solo.
3. **«Análisis de la foto en este navegador (aproximado)»**: solo para fotos sin color en el texto ni en la memoria.

El texto y la memoria **no** son reconocimiento visual y nunca se presentan como tal.

**Revisión:** cada color muestra su foto, su nombre actual, el estado (**Sugerencia**, **Confirmado**, **Por
revisar**, «Analizando…»), la procedencia y un campo «Nombre propuesto» que se puede corregir («BLANCO / AZUL»). Se
eligen varias («Elegir todas las sugerencias», casillas) y **«Aplicar elegidas (N)»** las aplica de una vez. Las del
análisis de la foto **nunca vienen preseleccionadas**. Un color dudoso puede quedar sin propuesta. Aplicar:

- solo cambia el **borrador** del lote (el inventario, al guardar el lote, como siempre);
- **no sustituye nunca** un nombre escrito o corregido a mano (tampoco si se corrigió mientras se analizaba);
- cambia **solo el nombre** de los colores elegidos: **el tono del círculo (`muestra`) y «Círculo / Foto» no
  cambian nunca** desde aquí (se eligen en la ficha o en «Ajustes del lote»). Ya no existe «Usar también el tono #…
  para el círculo». Un recuerdo antiguo que traiga un tono sigue siendo válido (se lee, se exporta y se importa igual),
  pero ese tono no se propone ni se aplica; los tonos que ya configuraste en tus fichas se conservan;
- dos colores con el mismo nombre (dos «NEGRO») siguen siendo **dos colores**.

**Ver la foto en grande:** la miniatura de cada fila (de 96 a 112 px en celular, algo mayor en computador, siempre la foto **completa** y
sin deformar, para reconocer la zapatilla sin abrirla) es un botón con «Ampliar foto» debajo de la imagen —nada se
superpone a la foto— que abre esa foto en un visor (`visor-foto.js`), para escribir el nombre mirando la foto sin
buscar el color en la ficha. En la tarjeta, arriba van la foto y los datos del color; debajo, «Elegir» y «Nombre
propuesto» con todo el ancho. Sin foto, la fila dice «Sin foto» y no ofrece ampliar.

- Muestra la foto **completa** al abrir, con sus proporciones y con la **mejor resolución disponible de esa misma foto**
  (los bytes optimizados que se subirán, o su dirección si ya se subió; no la miniatura reducida). Nunca la amplía por
  encima de su tamaño real al ajustarla. Sin filtros ni cambios de color.
- **Celular:** pantalla completa con fondo oscuro sobrio, el nombre de la foto y **«Cerrar»** siempre arriba, y abajo
  «−», el nivel, «+» y «Ajustar imagen» (áreas de 44 px). Pellizcar o doble toque para acercar; arrastrar para mover.
  Respeta las áreas seguras y se reajusta al girar el celular o cambiar el tamaño. **Computador:** un recuadro centrado;
  rueda o doble clic para acercar, arrastrar para mover; un clic fuera del recuadro lo cierra.
- **Teclado:** + y − acercan y alejan, 0 ajusta, las flechas mueven y **Escape cierra solo el visor** (el importador
  sigue abierto y la página de fondo, bloqueada). El zoom general del navegador (Ctrl/⌘ con + o −, Ctrl con la rueda)
  no se toca.
- **Solo muestra:** abrir, acercar o cerrar no elige, no cambia nombres, no aplica, no recuerda, no guarda ni analiza.
  Al cerrar, lo escrito, las casillas y la posición de lectura siguen igual y el foco vuelve a la miniatura (o a la que
  la sustituyó si el asistente se repintó). Cerrar el importador o perder la sesión cierra también el visor.
- **Mientras se guarda el lote** el visor sigue disponible («sug-ampliar» es una acción de presentación, la única
  «sug-*» autorizada); los nombres, las casillas y las acciones de aplicar siguen bloqueados, también en lo que se
  repinta durante el guardado.
- Es **un único visor** para todo el panel (se crea al primer uso). La foto grande se carga al pedirla; si llega tarde
  la de una apertura anterior, se descarta. Solo libera la URL `blob:` que crea él mismo: no toca las de las
  miniaturas ni las fotos del borrador. Si la foto no se puede cargar, lo dice dentro del visor y cerrarlo no cambia
  nada más.

**Contexto de cada propuesta:** cada fila guarda el lote, el ámbito (proyecto y usuario), el proveedor, si la memoria se
pudo leer y qué nombres había recordados para cada foto cuando se buscó. Si cambia el proveedor (también al Perfil
general) o la sesión, la fila se ve como **«Por revisar»** («Se buscó con A; ahora es B…»), no se puede elegir ni
aplicar y no se recuerda nada hasta volver a buscar; lo escrito a mano en el asistente se conserva y, al buscar de
nuevo, se comprueba con el proveedor nuevo. Una lectura de la memoria o un análisis que responden después de un cambio
de proveedor o sesión no preparan nada con el contexto viejo; una escritura ya en curso va al proveedor con que se
revisó y aplicó, nunca al nuevo.

**Aplicar y recordar son dos resultados distintos**, y el aviso dice cada uno:

- **Aplicar** cambia el nombre en el borrador (con las reglas de arriba).
- **Recordar** (solo con un proveedor) guarda el nombre para la foto exacta **solo si la memoria se pudo leer al buscar**
  y **solo si lo recordado para esa foto sigue siendo lo que se revisó**. La comprobación y la escritura van en una
  misma transacción de IndexedDB (`confirmarColores` en `borradores.js`), así que otra pestaña no puede colar una
  decisión entre las dos.
- Si la memoria no se pudo leer: se aplica al borrador y **no se sustituye nada** («1 nombre no se recordó: no pudimos
  leer los nombres confirmados…»). Al buscar de nuevo con la lectura recuperada, si la ficha y la memoria discrepan
  («En la ficha está «ROJO» y con A confirmaste antes «AZUL»…»), queda **«Por revisar»** con «Usar «X»» para cada
  nombre: se resuelve eligiendo.
- Si lo recordado cambió desde la revisión (otra pestaña, una memoria importada): se aplica al borrador, no se toca la
  memoria y la fila queda **«Por revisar»** con los nombres vigentes para elegir expresamente.

Los controles desactivados del asistente (una casilla «Elegir» sin propuesta o de otro proveedor, «Aplicar elegidas (0)»,
el alcance mientras se busca) llevan `data-bloqueado`: el importador reactiva al actualizar el pie todo control que no lo
lleve, y sin esa marca volvían a funcionar según el orden de repintado (se veía en Firefox).

**Análisis:** barra de progreso («Analizando fotos: 3 de 12») y **«Detener»** (lo ya sugerido se conserva; lo
pendiente queda «Por revisar»). Concurrencia limitada (2 a la vez), un solo trabajo a la vez (pulsar dos veces no
duplica). Una respuesta tardía no cambia otra ficha, una foto sustituida ni un nombre editado. Las propuestas se
conservan al cambiar de ficha o de vista (mientras el lote siga abierto; no se guardan en el borrador). Si el
analizador falla, la fila queda «Por revisar» y la edición a mano sigue igual.

**Analizador elegido: local, en el navegador** (`sugerir-colores.js`, lienzo de 192 px, sin dependencias, sin coste,
nada sale del navegador, funciona en celular: ~10–30 ms por foto). No usa el color predominante de toda la imagen:
quita las franjas lisas de una captura de pantalla, compara el **centro** con el **borde** (un color que abunda en el
centro y no en el borde es de la zapatilla), descarta tonos de piel, y **se abstiene** cuando la zapatilla no se
distingue del fondo, cuando el color principal del centro también está en el fondo o cuando hay varios colores sin uno
claro. Única comprobación con fotos reales hasta ahora: una **muestra pequeña** de 28 capturas de proveedores del
proyecto, revisadas a ojo (no se enviaron a nadie): propuso en 9 y se abstuvo en 19; de las 9, el color principal fue
correcto en 8 (una azul marino muy oscura salió «NEGRO»); suele omitir el segundo color, y las zapatillas blancas o
claras sobre fondos claros casi siempre quedan «Por revisar». **No es una validación del reconocimiento**: 28 fotos de
pocos proveedores no dicen cómo se comporta con otros catálogos, fondos o luces. Es una ayuda aproximada que siempre
se revisa. Las pruebas automáticas usan fotos sintéticas o un analizador simulado: comprueban el comportamiento del
asistente y del almacenamiento, no la precisión.

Alternativas evaluadas (documentación oficial): Google Cloud Vision `IMAGE_PROPERTIES` devuelve los colores dominantes
de la imagen entera (no los de un objeto), justo lo que no se quiere. Claude (visión) reconoce mejor, pero cuesta por
imagen (tokens por bloques de 28×28 px) y exige un endpoint protegido en el servidor con su clave: este proyecto no
tiene funciones de servidor, así que **no se preparó** esa integración (ni claves ni consumo facturable). Se podría
añadir más adelante sustituyendo el analizador, con autorización expresa.

**Memoria de nombres confirmados** (almacén `colores` de IndexedDB, versión 5 de la base; la 4 se amplía sin tocar lo
anterior): solo lo **aplicado** (una decisión confirmada), por proyecto, usuario y **proveedor estable** (nunca con el
Perfil general), con la huella exacta de cada foto del color. Confirmar un nombre para una foto retira los otros de esa
foto y proveedor, **solo si siguen siendo los que se revisaron** (ver «Aplicar y recordar» arriba). Va en **«Exportar memoria» / «Importar memoria»** (Novedades): el archivo lleva `colores` (opcional:
una memoria anterior, sin ellos, se sigue leyendo igual); importar solo añade lo que falta (nunca sustituye uno local;
si choca, quedan los dos como conflicto). Si la memoria no se puede leer: no se trata como vacía (la búsqueda lo dice y
lo que dependa de ella queda «Por revisar»), y la exportación se detiene antes de descargar un respaldo incompleto.

### Una ficha activa y navegación del pie

El lote muestra **una ficha a la vez** (la activa), con **todos sus colores**: con lotes grandes no se montan cientos de
formularios. Junto a «Guardar lote», **la anterior, la actual y la siguiente** («‹ 8 · Ficha 9 · 10 ›»; solo las que
existen: en la primera no hay anterior ni en la última siguiente, y con una sola ficha no hay navegación), las demás
cercanas con su número si caben en el ancho real del pie, y **«Más fichas»**, con la lista completa (número, nombre, colores y estado:
errores, por revisar, guardada) y, arriba, «Ver todas como tarjetas». Cambiar de ficha conserva lo escrito (ya está en el lote) y la posición de lectura de
cada ficha; al volver desde otra vista sigue la misma ficha activa; si se quita la activa, pasa a serlo la siguiente (o
la anterior, si era la última). Validar, guardar, el borrador, el respaldo y los ajustes en bloque cuentan **todas** las
fichas; «Guardar lote» sigue siendo del lote entero. Un error, «Ver en el lote», «Ver pendientes» y Novedades llevan a
su ficha, color y campo. Escape cierra la lista de fichas sin cerrar el importador. El nombre accesible de cada acceso
lleva el número y la zapatilla («Ficha 8 · NIKE …»). La anterior nunca cede su sitio a la siguiente, nunca se oculta
«Guardar lote» (con su recuento), nada se amontona y todos los botones miden al menos 44 × 44 px. Cómo se reparten en
filas: ver «Pie compacto».

### Pie compacto (celular)

El pie del importador es una **fila flexible**: la navegación entre fichas y el guardado comparten fila cuando caben de
verdad (lo mide el navegador, no un ancho fijo) y, si no, bajan a **dos filas en las que cada botón se estira** (sin
huecos). En el celular, «Guardar (N)» (el nombre accesible sigue siendo «Guardar lote como oculto (N)») y un relleno
lateral justo: con números de una y dos cifras, «‹ 8 · Ficha 9 · 10 › · Más · Guardar (15)» va en **una fila desde
360 px**; a 320 px (y con tres cifras en los más estrechos) en dos filas llenas. En tableta (hasta 819 px) también comparten fila con
«Cerrar» y «Guardar lote como oculto»: se ven la anterior, la actual y la siguiente; las cercanas de más lejos aparecen
según el ancho interior del pie (±2 desde 860 px, ±3 desde 980 px y ±4 desde 1100 px: en la práctica ±2 en
ventanas de unos 960–1240 px y ±4 en un portátil de 1366 px; comprobado sin desbordes con números de tres cifras). El pie va pegado al borde inferior respetando el
área segura (`env(safe-area-inset-bottom)`).

**Avisos.** Un aviso rutinario largo es, en el celular, una **franja de una línea** con **«Ver aviso»** (antes «Ver
todo», que se confundía con «Todas las fichas»); lo despliega entero y «Plegar aviso» lo recoge. **Sin aviso no hay
fila de aviso.** Los avisos que piden actuar (datos por corregir, con acciones o de error) se ven **enteros**, y la
confirmación de cierre («Seguir editando», «Cerrar y conservar», «Descartar») sigue en el pie. Los avisos temporales
del tablero no cambian.

Medido con la misma prueba (15 fichas, en la ficha 9, aviso «Se crearon 15 publicaciones…»; Chromium, emulación):

| Ventana | Pie con aviso (antes → ahora) | Pie sin aviso (antes → ahora) | Área útil con aviso (antes → ahora) |
| --- | --- | --- | --- |
| 320 × 568 | 157 → 153 px | 109 → 105 px | 268 → 272 px (+4) |
| 360 × 640 | 157 → 105 px | 109 → 57 px | 340 → 392 px (+52, +15 %) |
| 390 × 844 | 157 → 105 px | 109 → 57 px | 544 → 596 px (+52, +10 %) |
| 430 × 932 | 157 → 105 px | 109 → 57 px | 632 → 684 px (+52, +8 %) |
| 768 × 1024 (tableta) | 193 → 141 px | 121 → 69 px | 678 → 730 px (+52, +8 %) |
| 1366 × 900 (portátil) | 141 → 141 px | 69 → 69 px | 558 → 558 px (sin cambio) |

Sin aviso, el área útil gana lo mismo (+52 px de 360 a 768). A 320 px la navegación y el guardado no caben en una fila:
siguen en dos filas llenas y la ganancia es solo de 4 px. En el computador el pie ya era compacto y no cambia.

### «Todas las fichas»

En la vista Lote, justo encima de las fichas (no es una barra fija), un selector **«Una ficha» / «Todas las fichas
(N)»** (`aria-pressed`; en el celular más estrecho, «Todas (N)» con el nombre accesible completo). «Una ficha» es lo de
siempre. **«Todas las fichas»** muestra el lote como una **lista continua de tarjetas** en el mismo orden: número y
nombre, miniatura (carga diferida), cantidad de colores y estado («Sin pendientes», «Por revisar», «N errores»,
«Guardada», «Fuera del guardado», «En Novedades»…). En el celular, tarjetas compactas en una columna; en el computador,
filas anchas que añaden el nombre y el precio de cada color (hasta cuatro y «y N más») para comparar. Cada tarjeta tiene
**«Configurar»** / **«Plegar»** (`aria-expanded`, `aria-controls`) y **«Ver sola»**. Desplegada, la tarjeta contiene la
ficha completa (la misma de «Una ficha»: colores en vertical, «Incluir en el guardado», «Quitar ficha», agrupar,
decisiones…). Se pueden tener **varias desplegadas** y editarlas a la vez: desplegar o plegar una no toca las demás.

- **Ficha actual.** Sigue habiendo una sola: la última desplegada o en la que se trabaja (el foco dentro de su
  configuración), marcada con borde y «Ficha actual». «Sugerir colores» → «Solo la ficha actual» y los demás alcances
  «de la ficha actual» la usan: **ver todas no aplica nada a todas**.
- **Modo y posición.** Es presentación: el modo, las desplegadas y la posición de cada modo se conservan al repintar,
  al cambiar de vista y con la cabecera recogida (no se guardan en el borrador). «Una ficha» (en el selector, en el pie
  o «Ver sola») vuelve a la ficha actual (o a la elegida) y a su lugar de lectura; «Todas» vuelve a donde estaba. Pulsado
  en el selector, el selector se queda en el mismo sitio de la pantalla.
- **Pie en «Todas».** Sin anterior/actual/siguiente: solo «Una ficha» y «Guardar» con su recuento.
- **Errores.** Un error de validación despliega su ficha (sin salir de «Todas») y lleva al campo; las demás muestran
  «N errores» en su tarjeta. Guardar, validar, el borrador, el respaldo y los ajustes en bloque siguen contando todas las
  fichas con sus alcances de siempre.
- **Rendimiento.** Las tarjetas plegadas no montan formularios (solo al desplegar). Escribir repinta la ficha en la que
  se escribe y, en «Todas», solo las desplegadas (las coincidencias con otras fichas); las plegadas no se reconstruyen.
  Medido (emulación, portátil): pasar a «Todas» con 200 fichas en 31–66 ms (Chromium), 36 ms (Firefox) y 163 ms (WebKit); desplegar una en 7–19 ms (Chromium), 31 ms (Firefox) y 52 ms (WebKit); volver a «Una ficha», 12–25 ms (Chromium) y 20–44 ms (Firefox, WebKit).
- Todos los controles nuevos son `type="button"`, solo muestran (también mientras se guarda) y no escriben ni guardan
  nada por sí mismos.

### Bloqueo de la edición mientras se guarda (correcciones)

Mientras se guarda el lote, **ninguna ficha aparenta admitir una edición que después se descartaría**. Antes, el bloqueo
solo alcanzaba a lo que existía al pulsar «Guardar»: una ficha montada después (desplegar una tarjeta en «Todas», cambiar
de modo, «Ver sola» o, **ya desde la base `4be7cb8`**, ir a otra ficha en «Una ficha» desde el pie) aparecía editable y
lo escrito se perdía en silencio. Ahora hay **un solo criterio** (`aplicarBloqueo` en `importador.js`) que respetan todos
los caminos de pintado: el pie lo aplica a todo el importador; al reemplazar una ficha o la lista se aplica en el acto, y
lo que cualquier otro camino (también los módulos) monte o reactive durante el guardado lo recibe antes de poder usarse
(un `MutationObserver` sobre el importador, que no hace nada fuera del guardado).

- **Disponible**: lo que solo muestra: cerrar (con su confirmación), «Recoger» / «Ampliar» la cabecera, «Ver aviso», el
  desplazamiento rápido, la navegación entre fichas del pie y «Más fichas», «Una ficha» / «Todas las fichas»,
  «Configurar» / «Plegar», «Plegar las desplegadas», «Ver sola» y la miniatura de «Sugerir colores» que abre el visor
  de la foto (`sug-ampliar`, la única acción «sug-*» autorizada; los controles del visor están fuera del importador y
  no se bloquean). (Las vistas Importar / Revisar / Lote / Novedades
  siguen bloqueadas mientras se guarda, como antes: abrir «Novedades» cambia el estado del lote.)
- **Bloqueado**: todo lo que cambia datos, selección, fotos o agrupación (campos, precios, el mensaje, casillas,
  opciones, duración, fotos, agrupar, quitar…): `disabled` (estado accesible), atenuado y sin cursor de escribir; el menú
  de categoría con `aria-disabled` y sin abrirse; la zona de fotos no abre el selector de archivos.
- **Al terminar, fallar o rechazarse** se reactiva **solo lo que bloqueó el guardado** (`data-bloqueo-guardado`). Lo
  desactivado por su propio motivo (`data-bloqueado`, como la duración sin la migración, o lo que se pinta ya
  desactivado) sigue igual; antes, cada actualización del pie reactivaba todo lo que no llevara `data-bloqueado`.
- El guardado no cambia: mismas operaciones, versiones e identificadores; nada se reenvía ni se duplica.

### Cabecera recogida o ampliada

Debajo de las vistas, a la derecha de la fila del guardado y «Borradores», un botón con flecha: **«Recoger cabecera»** /
**«Ampliar cabecera»** (`aria-expanded`, `aria-controls` con las vistas y el estado; solo flecha por debajo de 400 px).
Va en esa fila, que ya medía 44 px por «Borradores», para no quitar altura al contenido de trabajo (el criterio
aprobado del 55 % en 360 × 640 se mantiene). **Recogida**, una franja: «Importador · Lote» (la vista actual), el
estado del guardado resumido («Guardado · hora»; un **error se ve entero**, con «Exportar respaldo»), «Cerrar» y
«Ampliar». Las vistas y «Borradores» se ocultan con `display: none` (no se alcanzan con Tab) y vuelven al ampliarla.
Es solo presentación: dura la apertura (al abrir, siempre ampliada, en «Importar», arriba y con el foco en el título),
se conserva al cambiar de vista, de ficha o al repintar, no toca el lote ni escribe nada. El área que se desplaza
conserva su `scrollTop`: lo que se estaba leyendo sigue en el borde superior, sin saltos; la barra de desplazamiento
se recoloca con la nueva altura. No se anima la altura (solo gira la flecha; nada con «reducir movimiento»).

### Desplazamiento rápido

En el importador y en el editor (la zona que realmente se desplaza, nunca la página de fondo), una barra compacta en la
esquina inferior derecha: **↑ / ↓** por tramos (85 % de la altura visible) y **⋯** con **«Ir al inicio»** e **«Ir al
final»**. Solo aparece con contenido largo, y siempre en un **espacio reservado**, fuera de lo que se lee. No toma el foco al pulsarla con el dedo o el ratón (lo escrito, la
selección y el foco se quedan); con el teclado se alcanza con Tab, Intro la activa y Escape cierra «⋯». En los
extremos, los botones de ese lado quedan no disponibles. Va en vertical, en un **margen derecho que la zona deja libre**
(también en celular, donde es más estrecho: el botón de 44 px y poco más). Así no tapa etiquetas, campos, fotos ni
mensajes en ninguna posición, tampoco mientras se desplaza (ya no se desvanece), y no le quita altura al contenido (en
360 × 640 sigue ocupando más del 55 % de la pantalla; una franja debajo de la zona lo dejaba en un 48 %). A cambio, en
celular el contenido es unos 44 px más estrecho. Con «reducir movimiento», el salto es inmediato. El importador
se sigue abriendo en «Importar», arriba, con el foco en el título.

### «Cambiar estado» compacto (tablero)

Cerrada, la barra de la selección muestra el resumen, «Ver selección», «Quitar» y «Cambiar estado». Abierta en celular,
solo las seis acciones en dos columnas (Confirmó el proveedor, Nueva publicación, Marcar agotada, Dejar por revisar,
Activar tallas, Desactivar tallas) con una cabecera mínima (cuántas y **«Volver»**, que cierra conservando la
selección). Escape la cierra si no hay un diálogo encima. Solo cambia la presentación: las acciones, sus confirmaciones
y lo que escriben son los de siempre («Activar tallas» no confirma disponibilidad).

### Avisos temporales

Los avisos de éxito o «sin cambios» se cierran solos **5 s** después de tener el resultado final (y de terminar la
acción); se pueden cerrar a mano. Nunca se cierran solos los errores, los resultados parciales o sin confirmar ni los
que piden intervenir, ni el progreso, las confirmaciones o los reintentos. La cuenta se detiene solo con la
**interacción real** y vuelve a empezar (5 s) cuando termina:

- **Teclado dentro del aviso** (se llegó con Tab o se pulsó una tecla con el foco dentro), mientras la página tiene el
  foco.
- **Ratón o lápiz que se movió hasta el aviso**, mientras sigue encima.
- **«Ver detalle por talla» abierto**, y la **pestaña oculta**.

No cuentan los estados residuales del navegador, que antes lo dejaban a la vista **para siempre** (recorrido reportado:
acción → abrir el detalle → plegarlo → seguir con otra talla). Causas demostradas con pruebas en Chromium, Firefox y
WebKit: (1) tocar o hacer clic en el resumen deja el **foco en el resumen** y contaba como lectura (en WebKit, pulsar
otra talla ni siquiera lo mueve); (2) **`:hover` sin movimiento**: el aviso aparece, o se desplaza al abrirse la barra
de la selección, bajo un puntero quieto o bajo el último toque, y queda pegado; (3) cuando ese `:hover` desaparecía por
un cambio de diseño no llegaba ningún evento y la cuenta no se reanudaba. Ahora se descarta el foco que no llegó con el
teclado, los movimientos que repiten la última posición (los provoca el diseño, no la persona) y el puntero táctil.

Cada aviso tiene su identidad: el temporizador de uno anterior nunca cierra uno nuevo; sustituirlo, cerrarlo o cerrar
sesión cancelan su cuenta. «Cerrar aviso» lo quita al instante: ni la recarga tardía del catálogo ni «Actualizar» lo
hacen reaparecer (tampoco el aviso de un modelo cerrado mientras se releía el catálogo se traslada a otro). Cerrar
solo afecta a la presentación. No tapa la barra de la selección.

## Importar desde WhatsApp (18)


El botón **«Importar desde WhatsApp»**, junto a «Agregar zapatilla», prepara varias zapatillas a la
vez a partir de las publicaciones del proveedor. Cada publicación se presenta en este orden:
**«Pega aquí el mensaje de WhatsApp»** (visible y con el foco al abrir), **«Fotos de esta
publicación»**, **«Datos reconocidos»** (editables; lo dudoso lleva «Revisar») y **«Ajustes
adicionales»** (categoría, guía de tallas y cómo mostrar el color). Orden de la ventana (19):
**«Ajustes para varias fichas»** (bloque plegable y compacto), **«Fotos para varias fichas»** y después
las fichas. El bloque de ajustes conserva sus valores y si está abierto o cerrado al añadir publicaciones.

1. Pega el **mensaje** de la publicación. Se lee **en el navegador** (`texto-proveedor.js`): marca
   (lista de marcas conocidas y las del catálogo), modelo, público (Hombre, Dama, Unisex), precio en
   COP (`$115.000`, `115.000`, `115 mil`), tallas EU y, si hay una línea que solo nombra colores, el
   color. Una misma línea puede traerlo todo («Reebok Club C Bulc🔥tallas 40-41-42-43-44 euro $80.000»):
   se toman el precio, las tallas y el teléfono, y el resto de la línea se sigue leyendo (marca, modelo,
   público, color); los emojis pegados a las palabras no estorban. Un teléfono en una línea con datos se
   omite, con su frase de contacto («Escríbeme al…»), sin perder esos datos. **Listas y rangos:**
   «40-41-42-43-44» y «40-42-44» son listas (40-42-44 = 40, 42 y 44); «40 al 44», «40 hasta 44» y
   «40-44» (solo dos tallas) son rangos. Rangos como «40 al 44 Euro» se expanden a 40, 41, 42, 43, 44; las tallas explícitas siguen
   la gramática del editor (40 · 40,5 · 40.5 · 40 1/3). **Una sola talla** se reconoce cuando el texto
   la nombra («Talla 37», «Talla: 40,5») o cuando ocupa sola una línea («37», «40 1/3») y el texto no
   trae otras tallas; si ya trae un rango, esa línea suelta no se añade y la ficha queda «Revisar».
   Los modelos (603, 1080), los precios y los teléfonos nunca se leen como tallas. Teléfonos y texto
   promocional («RECARGA», «Te atiendo por aquí…», emojis, ✅) se omiten: son texto del proveedor. Lo
   que no se reconoce queda vacío y marcado **«Revisar»**.
2. Añade las **fotos originales**: arrástralas sobre la zona de fotos (escritorio) o elígelas desde la
   galería (celular). Se validan y convierten a WebP aquí, con los mismos límites del editor. La
   primera es la **principal** («Hacer principal» la cambia). Cada foto tiene **«Quitar foto»**
   (también mientras se optimiza: no reaparece al terminar). Si quitas la principal, la siguiente
   pasa a serlo y a ser la miniatura del selector; sin fotos se puede añadir otras. Una foto que ya
   se subió en un guardado fallido se borra de Storage al quitarla (o al descartar el lote) si
   ninguna galería la usa; con un guardado sin confirmar no se toca.
3. **«Añadir otra publicación»** crea otra ficha y lleva el foco a su cuadro del mensaje. Cada ficha permite editar marca, modelo, público,
   categoría, guía de tallas y, por color: nombre, tallas, fotos, **precio del proveedor** (solo para
   revisar, no se publica) y **precio de venta** (el que se guarda).
4. **Ajustes para varias fichas** (bloque plegable): se configuran **Público** (Hombre, Dama, Unisex),
   **Categoría**, **Tabla de la guía de tallas** (incluido «Sin indicar») y **Sumar al precio del
   proveedor**, y una sola acción, **«Aplicar ajustes a N fichas»**, los aplica a las fichas elegidas
   en **«Fichas que recibirán los ajustes»** (19): una casilla por ficha editable (número, marca, modelo
   y público), «Elegir todas» y «Quitar selección», con el recuento. Mientras no se elija nada son todas;
   una vez elegidas a mano, las fichas nuevas o separadas no se añaden solas y un aviso junto al bloque
   lo dice (igual al agrupar, quitar o guardar una ficha elegida). Es independiente de «Incluir en el
   guardado» y del reparto de fotos. «Sin cambiar» o un campo vacío conservan lo de cada ficha.
   El importe sumado queda en cada color que lo recibió: una ficha fuera de los destinos no lo hereda
   aunque después se relea su mensaje o cambie su precio del proveedor.
   Los valores se validan antes de tocar ninguna ficha (el error aparece junto a su control). El
   precio de venta = proveedor + importe se calcula siempre desde el del proveedor (aplicarlo dos veces
   no lo acumula); los escritos a mano se conservan; un color sin precio del proveedor queda con su
   precio de venta «Revisar» y lo demás se aplica. El público aplicado cuenta como elegido a mano: al
   releer el mensaje no se pisa. Un resumen dice qué se aplicó y cuántos precios se conservaron o
   quedan pendientes. Se guarda después, con «Guardar lote como oculto». Público y guía son
   independientes.
5. **Agrupar colores**: si dos fichas tienen la misma marca y modelo, la segunda propone «Agrupar como
   color de la ficha N» o «Son zapatillas distintas». «Agrupar con otra ficha» mueve los colores a
   cualquier ficha; «Separar en otra ficha» deshace. Cada color conserva su mensaje, sus fotos, su
   nombre, precio, tallas y forma de mostrarse; lo corregido a mano no se pisa al releer el mensaje.
6. **Coincidencias con el catálogo**: si la marca y el modelo ya existen, se muestran su código, su
   estado y sus colores, con **«Abrir en el editor»** (para añadir el color o revisar una reposición).
   Para crear otra ficha con el mismo modelo hay que marcar «Crear otra ficha con este mismo modelo de
   todas formas».
7. **«Guardar lote como oculto»** valida todo y guarda, una a una, las fichas válidas marcadas con
   códigos automáticos y `fn_admin_guardar_producto` (una transacción por ficha). Las fotos se suben
   al guardar, con la ruta de su ficha y color. El resultado se ve en cada ficha: las guardadas
   ofrecen «Abrir en el editor»; las fallidas conservan sus datos y se reintentan al volver a pulsar
   el botón (las guardadas no se reenvían). Si se pierde una respuesta, se comprueba con el
   identificador de la operación antes de reintentar: nada se duplica.
8. Las tallas nuevas quedan **por revisar**. Publicar y confirmar tallas se hace con las acciones de
   siempre del panel.

**Ventana:** la cabecera y el pie quedan fijos y solo se desplaza el contenido (el editor igual); al
llegar a un extremo, la rueda o el dedo no mueven nada más, y el panel de fondo queda quieto mientras
la ventana está abierta. Al cerrarla vuelven su desplazamiento, su posición y el foco en el botón que
la abrió.

Cerrar con fichas sin guardar ofrece «Cerrar y conservar el lote» (etapa 20: queda guardado como
borrador en este navegador, también si recargas, cierras el navegador o cierras sesión) o «Descartar el
lote» (borra el borrador local; ver «Borradores guardados en este navegador (20)»).

### Lectura del mensaje: público combinado y «todas las tallas» (19)

- Cada dato sale de la línea **completo, con sus conectores**: «DAMA 👸 Y CABALLERO 🤴», «para hombre o
  mujer», «y todas las tallas». Lo que queda es el modelo **tal como lo escribió el proveedor**
  («REEBOK PRINCENSA 💰$105.000 DAMA 👸 Y CABALLERO 🤴 TODAS LAS TALLAS🔥» → modelo PRINCENSA).
- **Público:** se suma lo que dice toda la publicación, también en líneas distintas o separado por
  emojis. Caballero y Dama (u Hombre y Mujer, en cualquier orden) o «Unisex» → **Unisex**.
- **Números de modelo:** sin «talla» ni «euro» delante, una talla empieza entre 30 y 50, así que
  «Air Max 90» o «Club C 85» se quedan en el modelo.
- **«Todas las tallas»** usa la regla del proveedor, centralizada en `REGLAS_PROVEEDOR`
  (`texto-proveedor.js`): Dama → 36 a 39; Hombre/Caballero → 36 a 44; Unisex (o Caballero y Dama) →
  36 a 44. Una nota breve lo indica («Tallas propuestas por «todas las tallas» (Unisex: 36 a 44)»).
  Sin público, no se propone nada y se pide elegirlo; al elegirlo (en la ficha o con «Aplicar todos los
  ajustes») se proponen las tallas de ese público. Si el mensaje trae también tallas numéricas, se usan
  esas y se explica la diferencia. Unas tallas escritas a mano no se tocan. Las tallas siguen naciendo
  **por revisar** al guardar. La regla no cambia la guía de tallas ni el público.
- Una frase de contacto en su propia línea («Dinos y te ayudamos sin falta», «Estamos atentos…») se
  omite como el teléfono; también «Aparta la tuya», «Aprovecha y pídela →» junto al teléfono.
- **Marcas:** además de la lista base (que ahora incluye **On**), se reconocen las del catálogo (también
  las creadas a mano en el panel) y las escritas a mano en otras fichas del lote. Siempre por palabras
  completas y la más larga primero («New Balance» antes que «Balance»). Una marca de una o dos letras
  como ON solo cuenta como primera palabra de la línea («Vans Slip On» es Vans). Si la marca está sola
  en su línea, el modelo es la línea siguiente. «EUR 36 AL 44» se lee como tallas.
- **«Numeración dama»** (o mujer) fija el público Dama y propone 36 a 39; **«Numeración hombre»** (o
  caballero) fija Hombre y propone 36 a 44; las dos en la misma publicación, Unisex y 36 a 44. Admite
  tildes, mayúsculas, emojis y que «Numeración» y el público estén en líneas seguidas. Las palabras están
  en `REGLAS_PROVEEDOR.numeracion` y los rangos son los mismos de «todas las tallas». Unas tallas escritas
  («Numeración dama: 37; 38») mandan: se usan solo esas.
- **Varios precios** («💥$125.000 … DISPONIBLE $115.000»): no se elige ninguno solo. Debajo del precio del
  proveedor aparecen **«Precios del mensaje»** para elegir el del proveedor; hasta entonces queda
  «Revisar». La elección cuenta como corrección a mano (se conserva al volver a leer el mensaje) y el
  precio de venta escrito a mano no cambia. Marca, modelo, público y tallas se leen igual.

### Versiones por público (19)

Dos publicaciones del mismo modelo para públicos distintos (NIKE 7 CAMARAS Dama y Hombre) son **dos
zapatillas independientes**. El modelo se escribe igual en su campo; el título de la ficha añade el
público («Ficha 2 · NIKE 7 CAMARAS · Hombre»), y así también los destinos del reparto de fotos.
- Mismo modelo y **mismo público**: se propone «Agrupar como color de la ficha N» o «Son zapatillas
  distintas». «Agrupar con otra ficha» solo ofrece fichas del mismo público.
- Mismo modelo y **público distinto**: un aviso informativo («Versión para Hombre de …; la ficha 1 es la
  versión para Dama») y se guardan por separado, sin pedir ninguna decisión.
- **Falta el público** en una de las dos: se pide elegirlo antes de decidir.
- **Catálogo:** si el modelo ya existe para el mismo público (o sin público), se pide decidir como
  antes; si solo existe para otro público, se informa («Se creará una zapatilla independiente para
  Dama») y se puede guardar sin marcar nada. La lista muestra el público de cada zapatilla existente.

### Asignar fotos por lote (19)

Arriba del importador, **«Fotos para varias fichas» → «Asignar fotos por lote»** permite elegir
varias imágenes a la vez y repartirlas como **fotos principales** de los colores que aún no tienen
fotos, en este orden: fichas en pantalla y, dentro de cada una, sus colores. Solo cuentan las fichas
editables marcadas con «Incluir en el guardado»; un color con fotos (también una que se está
optimizando) se salta. Si no queda ningún color sin foto, se dice y no se abre el selector.

Antes de aplicar se muestra **«Revisa el reparto»**: miniatura, nombre del archivo y destino (ficha,
modelo y color) de cada imagen. El orden de la lista es el que se usa: «Subir»/«Bajar» (teclado y
celular) u «Ordenar por nombre de archivo». «Cambiar destino» fija a mano el destino de una imagen
(«Volver al orden» lo deshace). Se avisa de los colores que quedarán sin foto y de las imágenes sin
destino. Las imágenes se optimizan de una en una con la validación y la conversión a WebP de siempre
(límites por archivo; una foto por color); una que falla **conserva su destino** y se puede
**reemplazar** o quitar, y las siguientes no se corren. Los destinos usan el identificador de cada
color: agrupar o separar fichas durante la revisión no los cambia. **«Asignar fotos»** aplica todo de
una vez (lo asignado sale de la revisión: pulsar dos veces no duplica nada); lo que falló o sobra se
queda para revisarlo. Las fotos van al borrador: se suben con «Guardar lote como oculto», y «Quitar
foto» y «Hacer principal» siguen funcionando. La revisión admite hasta 60 imágenes a la vez.

#### Elegir el orden con las fotos (22)

El selector de archivos del dispositivo puede entregar las imágenes en un orden distinto al de los clics y
no se puede recuperar ese historial. Por eso, en **«Revisa el reparto»**, **«Elegir orden con las
fotos»** deja elegirlo dentro del panel («El selector del dispositivo puede cambiar el orden. Aquí puedes
elegirlo antes de asignar»):

- **Galería:** miniaturas grandes (cuadrícula que baja a 2 columnas en celular; sin desplazamiento
  horizontal). Pulsar una foto la añade al final de la selección y muestra su número (1, 2, 3…). Pulsar
  otra vez la quita y renumera las siguientes. Cada miniatura es un botón de dos estados (`aria-pressed`),
  con su nombre, su «Recibida n.º k» y su posición si está elegida: funciona con clic, toque y teclado
  (Espacio e Intro), y el repintado conserva el foco y el clic.
- **Controles:** «Deshacer última selección», «Reiniciar orden», «Confirmar este orden (N)», «Usar el
  orden recibido» y «Cancelar». Las imágenes que no se eligen no se asignan.
- **Secuencia elegida:** antes de confirmar se ve cada foto con su destino (ficha, modelo y color) y los
  avisos de siempre: colores que quedarán sin foto, imágenes que sobran y cuántas quedaron sin elegir.
- **Confirmar** pone las elegidas al principio de la lista, en ese orden, y deja las demás al final
  como **«Sin elegir: no se asigna»**; «Incluir al final» las suma después.
- **Orden recibido y orden actual:** el *orden recibido* es el de llegada de los archivos (el número
  «Recibida n.º k», estable); el *orden actual* es el de la lista, que cambia al elegir, con «Subir»/«Bajar»
  o con «Ordenar por nombre». **«Usar el orden recibido»** recupera el de llegada de las imágenes que
  siguen en el reparto, las incluye todas (quita «sin elegir») y las asigna sin pulsar una por una. No
  cambia las claves, los archivos, las fotos optimizadas ni los destinos manuales, y no reincorpora las
  imágenes quitadas o ya asignadas. En borradores anteriores, sin número de recepción, cada imagen recibe
  el suyo en el orden en que está. «Subir», «Bajar», «Cambiar
  destino» y «Ordenar por nombre de archivo» siguen siendo acciones expresas (las «sin elegir» no se
  mezclan con las demás).
- **Identificadores estables:** cada imagen se identifica por su clave (`r1`, `r2`…), nunca por el nombre
  del archivo: dos imágenes con el mismo nombre se distinguen por su «Recibida n.º». Terminar de
  optimizar una imagen (o reemplazarla) no cambia el orden ni la selección.
- **Reglas que no cambian:** los destinos fijados a mano se conservan (también dentro de la secuencia
  elegida), se saltan los colores que ya tienen fotos (incluidas las que se están optimizando) y se
  avisa de lo que sobra o falta.
- **Guardado:** la selección en curso (`reparto.orden.elegidas`, con las claves en orden), las
  imágenes «sin elegir» y el número de recepción van en el borrador local y en su respaldo. Los
  borradores anteriores se leen igual (sin selección; las imágenes reciben su número en el orden en que
  están).

### Pegar varias publicaciones (20)

Arriba del importador, en **«Publicaciones del proveedor»**, el botón **«Pegar varias publicaciones»**
abre un cuadro donde se pegan muchos mensajes juntos (copiados del chat, con o sin la fecha y el nombre).
La entrada de siempre, un mensaje por ficha, sigue igual.

1. **«Revisar la separación»** propone dónde empieza cada publicación (`separar-publicaciones.js`):
   - el **encabezado** de un mensaje de WhatsApp («[22/11/26, 10:15] Nombre: …», «22/11/26, 10:15 -
     Nombre: …», «[10:15 a. m., 22/11/2026] Nombre: …»): el encabezado no pasa al texto;
   - una **línea separadora** de signos («-----», «=====», «*****»);
   - una línea que **empieza por una marca** cuando la publicación en curso ya trae un precio. Las líneas
     sin datos justo encima («🔥NUEVO INGRESO🔥», «RECARGA») van con la nueva; el teléfono o la frase de
     contacto del final se quedan con la anterior.
   **Una línea en blanco sola nunca separa**: los saltos internos se conservan. «<Multimedia omitido>»,
   «imagen omitida», «Se eliminó este mensaje» y «<Se editó este mensaje.>» no pasan al texto.
2. La vista previa muestra cada publicación con su texto tal cual, lo que se lee (marca, modelo,
   precio, tallas, público) y la casilla **«Crear esta publicación»**. Las **divisiones dudosas** se
   señalan con su motivo (una marca justo debajo de otros datos; un fragmento sin precio ni marca, que
   puede ser la continuación del anterior) y no se crean solas si no traen datos. Se corrige con
   **«Unir con la anterior»**, **«Separar…»** (eligiendo la línea con la que empieza la siguiente) o
   «La división está bien». Un fragmento vacío (solo una foto o un aviso de WhatsApp) no se crea.
3. **«Crear N publicaciones»** añade una ficha por publicación marcada **al final del lote**, sin tocar
   las que ya había (la ficha inicial se aprovecha solo si está completamente vacía). Cada una se lee con
   el perfil del lote y conserva su **texto original** («Ver el texto original pegado», con encabezados).
   Nada se agrupa solo ni se escribe en Supabase: después se usan como siempre el lector, «Agrupar», los
   ajustes y el reparto de fotos, y se guarda con «Guardar lote como oculto». Pulsar dos veces no crea
   nada más. Hasta 120 publicaciones de una vez.

### Varios colores en una publicación: «(N colores)» (20)

Si el mensaje dice cuántos colores tendrá la zapatilla —**«(2 colores)»** en cualquier parte de una línea
o **«3 colores»** sola en su línea, con mayúsculas o espacios—, el lector lo toma como **dato de
preparación**: no pasa al modelo, ni a las tallas, ni al precio. Sin cantidad, todo sigue igual (un
color). La expresión se reconoce aunque su valor no sirva («(-2 colores)», «(2.5 colores)», «(2,5
colores)», «(1000 colores)»): sale siempre del texto que se lee y el mensaje original no cambia. Un
valor negativo, cero, con decimales, por encima del límite real del catálogo (20 colores por zapatilla,
el mismo `LIM.colores` del editor) o dos cantidades distintas en el mismo mensaje quedan **«Revisar»**
con el valor tal como llegó: nunca se redondea ni se cambia por otro, y no se ofrece preparar colores
hasta corregirlo.

- **Pegar varias publicaciones:** la revisión muestra **«Colores a preparar»** en cada publicación (se
  puede corregir antes de crear) y el resumen distingue publicaciones, fichas y colores («5 publicaciones
  detectadas · se crearán 5 fichas con 9 colores»). «Crear N publicaciones» crea una ficha por
  publicación con sus colores. Una cantidad no válida se señala y se crea con 1 color.
- **Una sola ficha:** **«Cantidad de colores»** (junto al público) muestra cuántos tiene la ficha y
  cuántos se piden; **«Añadir N colores»** prepara solo los que faltan (pulsar dos veces o volver a leer
  el mensaje no añade más). Pedir menos **no quita nada**: para retirar un color, «Separar en otra ficha»
  y quitar esa ficha, como siempre. La cantidad escrita a mano manda sobre la del mensaje.
- **Colores preparados:** marca, modelo, público y categoría son de la ficha. Cada color nuevo propone
  las tallas y el precio del proveedor de la publicación (y los sigue al releerla mientras no se corrijan
  a mano); su nombre queda vacío y «Revisar». «Color 1», «Color 2»… son solo encabezados: el nombre real
  se escribe y es el que se guarda. Cada color tiene sus fotos (no se copia ninguna), principal, círculo o
  foto, tono y tallas. «Asignar fotos por lote» los recorre en su orden y salta los que ya tienen foto.
- Si el mensaje no trae modelo (p. ej. solo «HUGO BOSS»), queda «Revisar»: no se inventa. Los enlaces
  (wa.link, wa.me, URL) se omiten como el teléfono.
- La preparación se guarda en el borrador y en sus respaldos.

### Categorías: selector común (20)

Todas las categorías del panel usan el mismo selector desplegable (`categorias.js`): editor de zapatillas,
fichas del importador, «Ajustes para varias fichas» y categoría habitual del perfil. Ofrece **URBANAS,
RUNNING y CASUALES** y las categorías que ya existen en el catálogo, sin duplicados por mayúsculas o
espacios (la tienda no fija categorías propias: sus filtros salen del catálogo). **«Otra categoría…»**
abre un campo para escribir una nueva (se guarda en mayúsculas). La opción inicial depende del uso:
**«Selecciona una categoría»** (zapatilla o ficha: sigue siendo obligatoria), **«Sin cambiar»** (ajustes
en bloque: cada ficha conserva la suya) y **«Sin categoría predeterminada»** (perfil). Esas etiquetas y
«Otra categoría…» nunca se guardan. Abrir una zapatilla antigua no cambia su categoría: su valor aparece
entre las opciones tal cual. Elegirla a mano sigue mandando sobre el perfil y la relectura del mensaje.
Teclado: Intro abre, las flechas eligen, Escape cierra el menú (no la ventana); con ratón o tacto,
elegir lo cierra. Sin `<select>` (la CSP del panel lo impide en WebKit).

### Perfiles de proveedor (20)

**«Perfil del proveedor»** (plegable, bajo «Pegar varias publicaciones») elige el perfil con el que se
leen las publicaciones nuevas del lote y permite **crear, editar y eliminar** perfiles. El **Perfil
general** es el comportamiento de siempre (`REGLAS_PROVEEDOR`) y no se puede modificar.

Cada perfil guarda reglas **declarativas**, una por línea (nada de fórmulas ni código: cada expresión se
compara como palabras completas, sin tildes ni mayúsculas; los signos se toman literalmente):
- **Alias de marcas** `alias = marca` («NB = NEW BALANCE»). Gana la coincidencia más larga y un alias de
  una o dos letras solo cuenta al principio de la línea (las protecciones de ON, Vans Slip On, Air Max 90
  y Club C 85 se mantienen).
- **Expresiones de público** `expresión = dama | hombre | unisex` («chicas = dama»), además de las generales.
- **Palabras de «numeración»** `palabra = público` («niña = dama» → «numeración niña»).
- **Tallas por público** para «todas las tallas» y «numeración» (desde–hasta, tallas EU enteras, como mucho
  16 tallas). Vacío = el del Perfil general (Dama 36–39, Hombre 36–44, Unisex 36–44). Son convenciones
  del proveedor, no límites del catálogo.
- **Categoría habitual** (opcional): se propone en las fichas nuevas y nunca sustituye una escrita a mano
  (ni la de «Aplicar ajustes»).
- **Frases promocionales** que se omiten (no pasan a la ficha).

**Prioridad:** corrección a mano > dato explícito del mensaje (tallas numéricas, público escrito) > regla
del perfil > valor del Perfil general. Sin información suficiente, el dato queda «Revisar».

**Lo ya leído no cambia en silencio.** Cada ficha guarda una copia del perfil (y de su versión) con la
que se leyó; cambiar el perfil del lote o editarlo solo afecta a las publicaciones nuevas. Si hay fichas
leídas con otro perfil o con una versión anterior, aparece **«Volver a leer N fichas con «…»»**: es la
única forma de releerlas y conserva lo corregido a mano. Eliminar un perfil no cambia los borradores ni
las fichas que lo usaron (el lote lo muestra como «(eliminado)» y conserva sus reglas). Las fichas que
aún no tienen mensaje toman el perfil del lote.

**«Recordar para este proveedor»** aparece en «Datos reconocidos» cuando una corrección a mano puede ser
una regla: el alias de una marca que el lector no reconoció («Se guardará: «ZX» = ADIDAS»), una categoría
habitual, el rango de tallas corregido en un color con «todas las tallas»/«numeración», o la expresión de
público (se escribe tal como aparece en el mensaje y se ve la regla antes de guardarla). **Solo se guarda
al pulsar «Recordar»**; «No recordar» la oculta para esa ficha. Se añade al perfil de la ficha (o al del
lote si la ficha se leyó con el general) y sirve para las publicaciones nuevas. Nunca se corrige la
ortografía de un modelo ni se convierte cada edición en regla. Los precios no forman parte del perfil: se
conservan el ajuste actual y la elección entre varios precios del mensaje.

### Borradores guardados en este navegador (20)

El importador se **guarda solo, como borrador, en este navegador** (IndexedDB, `borradores.js`): textos
pegados y su separación, mensajes originales, fichas, colores, agrupaciones y orden, datos reconocidos y
correcciones a mano (con la marca de lo escrito a mano), precios, público, categoría, guía y tallas,
**fotografías** (pendientes de subir, su orden y la principal), el reparto de fotos sin confirmar, cómo
se muestra cada color, los ajustes y selecciones, el perfil y sus reglas, el estado de revisión y los
identificadores y resultados de los guardados en Supabase. La cabecera dice **«Guardando…»**, **«Guardado
en este navegador · hora»** o el error.

- **Cuándo se escribe:** tras una pausa al editar (y como mucho cada pocos segundos mientras se escribe),
  al añadir fotos (el original, para recuperarlo aunque se recargue mientras se optimiza), antes de cada
  escritura en Supabase y al ocultar o cerrar la pestaña. Las fotos se guardan **una sola vez** (como
  bytes); teclear no las vuelve a escribir. Las fichas ya guardadas en Supabase no guardan sus fotos aquí.
- **Qué no se guarda:** contraseñas, tokens de sesión ni claves. Nada de esto se envía a Supabase:
  allí solo llega lo que guarda «Guardar lote como oculto».
- **Separación:** por proyecto de Supabase (URL) y UUID del administrador. Al cerrar sesión el lote se
  guarda y deja de mostrarse; solo vuelve al entrar con el mismo usuario en el mismo proyecto.
- **Al abrir el importador:** si hay borradores con trabajo pendiente, se elige **«Continuar»**,
  **«Empezar un lote nuevo»** (el anterior se conserva) o **«Eliminar»** (con confirmación). Cada uno se
  identifica por proveedor, número de publicaciones, guardadas en Supabase, trabajo pendiente y fecha.
  El botón **«Borradores»** de la cabecera abre la misma lista en cualquier momento.
- **Nada se borra solo**: ni por antigüedad, ni al cerrar el importador, recargar, cerrar el navegador o
  cerrar sesión. Un lote cuyas fichas ya están todas en Supabase se conserva en la lista hasta eliminarlo.
  Eliminar un borrador **no borra nada de Supabase ni de Storage** (los archivos sobrantes siguen el flujo
  de «Archivos sin usar»). «Descartar el lote», con el lote abierto, borra su borrador y, como antes,
  solo limpia de Storage los archivos que subió este lote y ninguna galería usa (limpieza verificada).
- **Espacio:** no hay una cuota fija. La lista muestra la estimación del propio navegador. Si falta
  espacio, el trabajo abierto sigue en pantalla, la cabecera lo dice y ofrece **«Exportar respaldo»**
  (desde lo abierto) y la lista de borradores para liberar espacio; nada se borra para hacer sitio y el
  borrador anterior queda intacto (cada guardado es una transacción completa o no ocurre).
- **Guardados interrumpidos:** antes de subir fotos se guardan sus nombres de archivo, y antes de
  `fn_admin_guardar_producto` su operación. Al recuperar, una ficha que estaba «Guardando…» vuelve
  **«sin confirmar»** (o «fallida» si no llegó a enviarse); al volver a guardar se **comprueba primero**
  (solo lectura) con su operación: si ya se guardó no se reenvía, y si no, se reintenta con la misma
  operación. Las fotos que estaban subiendo se vuelven a subir con el mismo nombre y, si ya estaban, se
  comprueba y no se duplican. Las fichas ya guardadas no se reenvían.
- **Dos pestañas:** cada borrador lo edita una sola pestaña. Si otra lo continúa, la primera intenta
  guardar lo suyo, se detiene y lo dice («Este borrador continúa en otra pestaña») con **«Continuar
  aquí»** (trae la última versión guardada). Solo afirma que sus últimos cambios se guardaron si de
  verdad se guardaron; si no, dice que no están en el borrador y ofrece **«Exportar lo de esta
  pestaña»**, y la pestaña que lo toma avisa de que la otra no lo confirmó. Nada se mezcla: un guardado de
  una pestaña que ya no lo tiene se rechaza.
- **Cambiar de lote sin perder nada:** «Empezar otro lote» y «Continuar» otro borrador solo sueltan el
  lote abierto si su guardado local se confirmó; si falla (p. ej. sin espacio), el lote sigue abierto y se
  explica. Al cerrar sesión con el guardado fallido, el lote queda retenido en memoria y vuelve al entrar
  con el mismo usuario y proyecto.
- **Qué cuenta como trabajo:** cualquier dato escrito o elegido a mano, aunque aún no haya mensaje ni
  modelo (marca, categoría, público, guía, cantidad de colores, nombre, precios, tallas, tono, forma o
  fotos de un color), los colores preparados y los ajustes del lote. La lista lo desglosa («Pendiente: 2
  fichas sin guardar, ajustes del lote»).
- **Respaldo:** «Exportar respaldo» descarga un `.json` (formato `gama-talla/borrador-importador`,
  versión 1) con los datos y las fotos. **«Importar un respaldo»** valida el formato, la versión y la
  firma de cada foto: si algo falla no se escribe nada. Con el mismo identificador que un borrador
  existente pregunta antes de sustituirlo. De otro proyecto o usuario solo se importa como borrador
  nuevo, sin sus guardados (lo guardado allí se trata como pendiente aquí).
- **Ojo:** los borradores viven solo en este navegador y con este usuario. Borrar los datos del
  navegador (o usar una ventana privada) los elimina: exporta un respaldo para conservarlos o
  llevarlos a otro equipo.

### Importar catálogo PDF (21)

**«Importar catálogo PDF»**, junto a «Pegar varias publicaciones», convierte los catálogos PDF del
proveedor en fichas del lote. Todo se lee **en este navegador** (`admin/catalogo-pdf.js` con PDF.js):
revisar documentos no escribe en Supabase ni cambia productos del catálogo. Solo **«Añadir al lote»**
crea fichas, que se guardan como siempre con «Guardar lote como oculto».

**Documentos y papel.** Se eligen uno o varios PDF y cada uno recibe un papel, corregible:
- **Descripciones, fotografías y precios de venta sugeridos** («Novedades»): descripción y foto de cada
  tarjeta, y el precio del recuadro bajo la descripción como **venta sugerida**.
- **Precios del proveedor** («Precios»): el **coste**, con su condición.
- **Descripciones y fotografías** (el catálogo sin precios): complementario.

El papel se propone por el **contenido** (tarjetas con importe destacado → venta; solo importes →
proveedor; sin importes → descripciones). El nombre del archivo solo desempata y el orden de selección no
cuenta. Cada papel corresponde a un solo documento. Si falta alguno se trabaja con lo que hay y se dice
qué queda pendiente (coste, venta sugerida o descripciones). El documento principal de la revisión es
el de venta; sin él, el de descripciones; sin ninguno, el de precios.

**Tarjetas.** Una tarjeta es un recuadro dibujado con **una** foto dentro.
- **Texto:** el que cae dentro del recuadro; nunca se mezcla con columnas, filas ni productos vecinos.
  Lo que va sobre la foto («NUEVO») es un adorno.
- **Fuera de las tarjetas:** la portada (un recuadro con varias fotos), las cabeceras, los números de
  página y la despedida. Cada documento dice qué páginas no tienen tarjetas y por qué.
- **Se conserva** la página, la posición, el texto original y el documento de procedencia de cada una.
- **La foto** es la imagen **original embebida** (sus píxeles, sin la etiqueta de precio ni la página).
  Se guarda en WebP (o JPEG) de alta calidad y, al añadirla, `fotos.js` la optimiza como cualquier otra.
- **Sin recuadros:** si la página no los trae, se reconstruye la tarjeta con la foto y el texto de
  debajo, y se marca para revisar.
- **PDF escaneado:** si las páginas son imágenes completas sin texto, se explica que no se pueden
  reconstruir las tarjetas con seguridad.

**Relación entre documentos: por la foto.**
- **Huellas:** cada foto tiene una huella exacta (SHA-256 de sus píxeles) y otra gris de 16×16. Los
  identificadores internos del PDF y el orden no cuentan: el cruce funciona aunque cambie el orden de
  páginas o productos.
- **Solo la exacta se usa sola:** los mismos píxeles en una única tarjeta del otro documento, y en ninguna
  otra tarjeta principal. Es lo único que aporta coste, descripción u otros datos sin preguntar. La tarjeta
  que se usa es la que el resultado señala como `elegida` (la de la huella exacta), nunca «la primera de
  la lista»: una foto distinta con la misma huella gris puede ir antes, y cambiar el orden de las
  candidatas no cambia el resultado. Dos tarjetas con la misma foto exacta siguen siendo ambiguas.
- **La aproximada es una propuesta:** la huella gris también reconoce una foto recodificada, pero dos fotos
  distintas pueden dar la misma (rojo puro y un verde medio tienen el mismo gris). Una candidata solo por
  la huella gris queda **«Revisar»**, con las dos fotos lado a lado para compararlas, **«Sí, es la misma»** y
  **«No corresponde»**. Hasta decidir, de esa tarjeta no se usa nada: ni el coste ni la descripción, tampoco
  al añadir al lote. La decisión se guarda con la tarjeta (repintar, recargar, borrador y respaldo) y se
  puede cambiar. Es independiente de la confirmación de fechas distintas.
- **Varias tarjetas posibles** (la misma foto repetida): queda **«Revisar»** con sus fotos y textos para
  elegir una o ninguna. Nunca se asigna un precio sin una correspondencia segura.
- **Sin correspondencia:** se dice, y sus datos quedan pendientes. Las tarjetas de otros documentos sin
  pareja se listan aparte.
- **Fechas distintas:** si los documentos son de fechas distintas (leídas de la portada), sus precios no
  se usan hasta confirmar que son la misma edición.

**Calzado, otros artículos y dudosos.** Se clasifica la **descripción**; los precios se enlazan después.
Una tarjeta de precios que solo trae un importe nunca se descarta por no decir tallas.
- **Señales de calzado:** EU, EUR o Euro con numeración, «Tallas» con números, «Numeración», «TODAS LAS
  TALLAS» y palabras de calzado.
- **Señales de otros artículos:** camiseta, conjunto, talla única, tallas S/M/L/XL, gafas, reloj, consola…
- **La marca nunca decide:** una camiseta Nike es ropa y un reloj Boss es un reloj. Tampoco «Euro» sin
  tallas.
- **Vistas:** **Calzado**, **Excluidos** (otros artículos, que no se añaden por omisión), **Dudosos**
  (señales contradictorias o ninguna, varias correspondencias, sin correspondencia, otra fecha, varios
  importes o incompatibles) y **Todas**. La clasificación se corrige a mano por tarjeta.

En los catálogos reales del 23-11-2026 se leen 78 tarjetas y 78 fotos en cada versión, que se cruzan
78 a 78 por huella exacta. 57 son de calzado (41 con EU/Euro y 16 con «TODAS LAS TALLAS») y 21 son otros
artículos.

**Precios: tres datos separados.**
- **Precio del proveedor** (coste): solo para revisar, nunca se publica ni pasa a descripciones o
  imágenes. Cada importe conserva su condición. En «PRECIO $95.000 / DISPONIBLE POR CAJA $85.000» se ven
  los dos, el segundo como condicionado. Ninguno se elige solo (ni el menor): queda «Revisar» y se elige
  en la ficha, donde cada opción muestra su condición.
- **Venta sugerida** del PDF, con las notas del documento («Precios sujetos a disponibilidad de tallas»).
- **Precio de venta elegido**: el único que se guarda en el catálogo. En la revisión se elige:
  - **Adoptar el sugerido tal cual.** Cuenta como escrito a mano: no se le suma ningún ajuste, y volver
    a leer el texto, cambiar el perfil, «Aplicar ajustes» o recuperar el borrador no lo cambian.
  - **Calcularlo después** con «Ajustes para varias fichas» (proveedor + importe). La ficha ofrece
    «Usar el precio sugerido».

Ejemplos comprobados: Nike Winflo 12 tiene un coste de 95.000 y una venta sugerida de 134.900; Hugo Boss
de la página 12, de 125.000 y 174.900. Nunca se inventa un importe que el PDF no trae.

**Datos de la ficha.** Se reutilizan el lector y los perfiles de la etapa 20.
- **Equivalencias explícitas y acotadas en el título:**
  - Como primera palabra: «AD» = ADIDAS, «NB» = NEW BALANCE, «BOSS» = HUGO BOSS.
  - En cualquier posición: «HOM», «HOMBRE», «CABALLERO» = Hombre, «DAMA», «MUJER» = Dama y
    «NIÑ@», «NIÑO», «NIÑA», «INFANTIL», «KIDS» = infantil.
- **Se retiran del modelo** el prefijo «NUEVO» y el público. El color también, cuando la estructura es
  clara (MODELO PÚBLICO COLOR, solo con nombres de color). Ante la duda, el texto queda en el modelo.
- **«HUGO BOSS» sola** deja el modelo **pendiente**: varios modelos distintos se titulan así y nunca se
  agrupan solos.
- **Tallas:** las explícitas mandan sobre la regla del perfil («Dama EU 36 AL 40» da 36 a 40, no 36 a 39).
  «TODAS LAS TALLAS» usa la regla del perfil según el público.
- **«NUEVO», «DISPONIBLE» y la fecha** no confirman tallas ni renuevan vigencias: las tallas nacen «por
  revisar», como siempre.
- **Calzado infantil** (EU 28 a 35): se conserva con toda su información y no se añade por omisión. Se
  explica que el catálogo actual solo tiene públicos Hombre, Dama y Unisex y tallas EU 30–50. Si se
  añade, sus tallas 28–35 quedan tal cual y la ficha no se guarda hasta decidir; nunca se convierte en
  calzado de adulto en silencio.
- **El lector común** ya no toma la condición de un precio («POR CAJA», «X MAYOR») como modelo. Vale
  también para WhatsApp.

**Asociaciones** (por tarjeta): **«Otra zapatilla»** (por omisión), **«Otro color de la misma
zapatilla que la tarjeta N»** (otro color con su foto, tallas y precios) y **«Otra fotografía del mismo
color que la tarjeta N»** (la foto va a la galería de ese color). Se propone la tarjeta anterior
incluida. Un destino inexistente, no marcado o circular se explica antes de añadir. Los contadores
separan tarjetas, fichas, colores y fotografías.

**Añadir al lote.** Solo crea lo marcado y no añadido aún: un segundo clic o un reintento no duplica
nada. Cada color guarda su procedencia (documentos, página y tarjeta), el texto original y el texto
preparado para el lector. Después siguen disponibles los ajustes para varias fichas, categorías, fotos,
círculo o miniatura, correcciones y «Guardar lote como oculto», con sus comprobaciones de guardados
parciales y respuestas perdidas.

**Borrador y respaldo.** Se guarda todo lo de la importación: los documentos (sin el PDF), las tarjetas,
las fotos (una sola vez por huella aunque esté en los tres documentos), las elecciones, los precios y las
asociaciones.
- **Imágenes de trabajo:** las fotos extraídas del PDF se guardan con una clase propia, «pdf», distinta de
  las fotos finales. Son WebP o, si el navegador no genera WebP, JPEG, y pueden pesar hasta 15 MB
  (`BYTES_PDF_MAX` en `borradores.js`).
- **Al importar un respaldo** se comprueba la firma real de cada imagen y su tamaño. Las fotos finales
  siguen exigiendo WebP de hasta 1 MiB, y los originales, JPEG, PNG o WebP de hasta 15 MB.
- **Compatibilidad:** los respaldos anteriores, sin la clase «pdf», se siguen importando igual. Un panel
  anterior a esta corrección no lee un respaldo que contenga imágenes de clase «pdf». Se recupera tras recargar desde «Continuar» y viaja en «Exportar respaldo». Un PDF ya leído
se reconoce por su contenido (SHA-256) y no se vuelve a leer. **«Cerrar la importación»** descarta la
revisión pendiente y conserva las fichas añadidas.

**Avance y cancelación.** Se lee página a página, cediendo el hilo entre páginas, con el avance de la
tanda a la vista («documento 2 de 3: página 5 de 22»). Ninguna página queda renderizada: se usan su texto,
sus trazados y la foto embebida, y cada página se libera al terminar. **«Cancelar la lectura»** detiene la
tanda: lo ya leído se conserva y el documento en curso no se añade.

**Límites:** hasta 3 PDF por importación (uno por papel), de 40 MB y 120 páginas cada uno, 60 imágenes por
página, 400 tarjetas por documento (y 400 fichas por lote) y fotos de hasta 25 megapíxeles. Esta entrega
se basa en el formato de los catálogos del proveedor: recuadros, foto JPEG y texto con fuentes estándar.

**Dependencia:** `admin/vendor/pdfjs-dist-6.4.299/` contiene PDF.js 6.4.299 (Apache-2.0) fijado y sin
modificar: `pdf.min.mjs`, su worker, la licencia y un LEEME con la integridad npm y el SHA-256 de cada
archivo.
- **Carga:** se pide con `import()` solo al leer el primer PDF.
- **Opciones:** sin evaluar código, sin fuentes del sistema, sin descargas extra, e imágenes decodificadas
  por PDF.js (los mismos píxeles en cualquier navegador).
- **CSP:** se añadió `worker-src 'self'`.
- **Build:** el paquete la copia y comprueba que esté.
- **Sin servicios externos:** ninguna IA ni clave de API.

### Novedades y diferencias: reconocer el inventario (23)

Al leer un catálogo PDF (o con **«Comparar con mi inventario»**, también para publicaciones de WhatsApp con
fotos) aparece **«Novedades y diferencias»**: compara cada entrada con tu catálogo **antes de escribir**.
Archivos: `inventario.js` (lógica, sin pantalla ni red), `novedades.js` (pantalla y guardado) y los almacenes
nuevos de `borradores.js`. Sin tablas ni migraciones en Supabase.

**Cada entrada se resuelve** como: *Crear otra zapatilla* · *Añadir un color a una zapatilla existente* ·
*Actualizar un color existente* · *Añadir otra fotografía a un color existente* · *Omitir esta entrada*. Se ven
juntos la foto y los datos de la entrega y, del destino, la foto, el modelo, el color, el código y su estado.

- **Proveedor de la entrega:** con un perfil es el del **perfil** (su identificador, aunque cambien sus reglas o
  su nombre). El **Perfil general no tiene proveedor**: se elige uno o se crea; sin proveedor no se usa la
  memoria. Lo recordado de un proveedor no se usa con otro.
- **Qué se reconoce solo:** únicamente una fotografía **idéntica** a una relación que confirmaste, del mismo
  proveedor, con un solo destino vigente. El destino se busca por los **UUID** del producto y del color y se
  muestran sus datos **actuales** (nombres y colores corregidos después).
- **Identidad de la foto:** se toma **antes** de optimizarla. En un PDF, el SHA-256 de sus píxeles; en una
  publicación de WhatsApp, el SHA-256 del archivo recibido. Nunca se compara con el WebP de Storage.
- **Qué queda para revisión** (nada se elige solo): foto parecida; varias relaciones posibles; datos
  contradictorios (otro modelo o público que al confirmarla: Hombre, Dama y Unisex no se mezclan solos); una zapatilla
  cuyo **público cambió** desde que se confirmó la relación, diga lo que diga la entrega; color
  desactivado; zapatilla retirada (además, no se puede elegir) o que ya no existe; el mismo modelo sin foto
  reconocida (la marca, el modelo y la referencia del proveedor no identifican un color). Lo reconocido o dudoso
  **no se añade al lote como ficha nueva** salvo que lo decidas.
- **Catálogo anterior a esta etapa:** se elige qué es la entrada y se **busca** la zapatilla y el color (código,
  referencia, marca, modelo o color); no se crea otra vez.
- **«Confirmar y recordar esta relación»** la guarda en la memoria; **«Usar solo esta vez»** no. Un color o una
  zapatilla que todavía no existe queda como **relación pendiente** hasta que su creación se confirma (en el lote:
  **«Recordar las fotos de las zapatillas nuevas del lote»** o el enlace de cada publicación).

- **Una confirmación vale en su contexto:** proveedor, destino, público de la zapatilla y de la entrega, y fotos de
  origen. Si algo de eso cambia, lo confirmado y los cambios elegidos **dejan de estar aprobados**. Con otro proveedor
  manda su propia memoria. Si no dice nada, el destino anterior queda propuesto y se confirma otra vez. Lo escrito se
  conserva como **«Cambios por revisar»**, con «Usar estos cambios aquí» o «Descartarlos». Al volver al contexto original,
  lo aprobado allí vuelve a valer. Las relaciones de ningún proveedor se borran. También son de su proveedor las fechas
  aceptadas y las relaciones pendientes de fichas nuevas.
- **Lo ya enviado no cambia de proveedor:** una operación en curso, sin confirmar o aplicada conserva el suyo; se
  comprueba y se reintenta con su identificador y se anota en su memoria.
- **Nombres y colores corregidos:** la relación sigue por los UUID; no son una contradicción.

**Diferencias y filtros:** Nuevas zapatillas, Nuevos colores, Cambios de precio, Cambios de tallas, Nuevas
fotografías, Sin cambios, Por reconocer o revisar y Omitidas (una entrada puede estar en varios). Los contadores
distinguen tarjetas o publicaciones, zapatillas y colores. Cada diferencia dice el valor actual o último conocido,
el propuesto, su documento y fecha, qué se modificaría y qué se conserva. **Nada viene seleccionado** salvo la
foto o el color que se pidió añadir.

- **Precios:** coste del proveedor, venta sugerida y precio del catálogo van separados. Un cambio de coste **no**
  cambia el precio; se conserva salvo elección expresa (venta sugerida, coste + ajuste del lote u otro). Varios
  importes o uno condicionado piden elegir el coste; nunca se toma el menor. Sin dato previo: «Sin historial».
- **Tallas**, tres cosas distintas:
  - **Anunciadas** frente a la última entrega revisada que traía tallas: lo que se deja de mencionar o se vuelve a mencionar
    cuenta como cambio de tallas («Esta entrega ya no menciona 42 y 43. Se conservan en el catálogo; no se desactivó
    nada»). **«Marcar como revisada»** lo anota solo en la memoria local, y la misma información no vuelve a salir.
    Tampoco la de un mensaje sin fecha, o anterior a la referencia, igual a lo último que se revisó.
  - **Nuevas** que se podrían añadir al catálogo (nacen «por revisar»; hay que elegirlas).
  - **No mencionadas** y desactivadas: se conservan. Una zapatilla que no aparece no se da por agotada.
  - Una entrega **sin tallas** no es una lista vacía: no se compara y no reemplaza a las últimas anunciadas.
- **Fechas:** un documento **anterior** al último revisado del proveedor se avisa y no pasa a ser lo más reciente;
  una fecha desconocida también. Para aplicar cambios de ellos hay que marcar la casilla. La fecha de un mensaje de
  WhatsApp sale de su encabezado, si lo trae.
- **«Dar por revisadas sin cambios»** anota lo visto en el historial local, sin escribir en el catálogo.

**«Aplicar cambios seleccionados»** actualiza zapatillas existentes; lo nuevo se sigue guardando, oculto, con
«Guardar lote como oculto» (la sección dice cuántas se crean y cuántas se actualizan).

- **Una operación por zapatilla:** lee el registro completo y su versión (lo mismo que el editor) y aplica solo lo
  elegido de **todas** sus entradas; códigos, referencias, propiedades, colores, galerías y tallas no elegidos se
  reenvían igual (con `activa_original`). No cambia si está publicada u oculta. Un **color nuevo** de una zapatilla
  publicada se crea **desactivado** salvo que elijas que se vea.
- **Nada idéntico se envía:** sin cambios reales no hay RPC ni subida de fotos.
- **Conflictos:** si la versión ya no es la que se revisó (o el servidor lo rechaza) no se escribe; se carga lo
  actual y se vuelve a revisar.
- **Guardado previo obligatorio:** antes de subir una foto quedan en el borrador local su archivo y su nombre, y antes de
  enviar, la operación completa con su identificador. Si ese guardado falla (o el navegador no permite guardar), **no se
  sube ni se envía nada**. Lo preparado sigue abierto, se avisa de que se perdería al recargar y se ofrecen
  «Reintentar» (los mismos nombres y la misma operación) y «Exportar respaldo». Sin almacenamiento se puede comparar y
  preparar; «Reintentar» comprueba si ya se puede guardar.
- **Lo mismo al crear zapatillas nuevas («Guardar lote como oculto»):** antes de subir una fotografía se comprueba que
  el borrador (con sus archivos y los nombres de destino) quedó guardado, y antes de llamar a `fn_admin_guardar_producto`,
  que quedaron guardados el cuerpo completo y el identificador de la operación. Esperar el guardado no basta: se mira
  su resultado. Si falla, ese paso no se hace, la ficha queda con el aviso «No se creó nada…» o «No se envió la ficha…»
  (lo que no se guardó se perdería al recargar) y se ofrecen **«Reintentar»** (solo esa ficha) y **«Exportar
  respaldo»** (también en la cabecera si el navegador no permite guardar). El lote sigue abierto y editable, pero no se
  sube ni se crea nada hasta que el borrador se guarde. Si falla con varias fichas, se detiene en la primera: la
  anterior queda creada y las siguientes, sin intentar.
  - El reintento usa el mismo producto, colores, tallas, nombres de archivo y operación: las fotos que ya llegaron a
    Storage se reutilizan sin subirlas otra vez.
  - Si el envío anterior había quedado sin confirmar, sigue «sin confirmar» (se comprueba con su operación antes de repetirlo).
  - Un fallo local **posterior** a una creación confirmada no la convierte en otra alta: el lote avisa de que el borrador
    no se pudo actualizar y, si se recarga, la ficha se comprueba con su operación y no se duplica. Si falla la memoria de
    asociaciones, solo se reintenta la memoria.
- **Respuesta perdida, recarga o fallo parcial:** la operación queda en el borrador antes de enviarse. Se comprueba
  por `ultima_operacion` y, si hubo otra edición después, por el historial del servidor (`historial.lote`). Si no
  llegó, «Reintentar» envía la **misma** operación y el mismo cuerpo. Las fotos conservan su nombre de archivo. Solo
  se anuncia lo confirmado.
- **Memoria local que falla tras guardar:** se dice qué queda pendiente (va en el borrador) y **«Reintentar guardar
  en la memoria»** no repite la escritura del catálogo.

**Memoria de reconocimiento** (al final de la sección): consultar, buscar, **Corregir** (otro color), **Olvidar**
(no cambia el catálogo), **Exportar** e **Importar** (archivo `gama-talla/memoria-inventario`, versión 1: relaciones
e historial, sin fotos; aparte del respaldo de borradores, que no cambia de formato). Etapa 24: el archivo lleva también
`modelos` (las equivalencias de nombres de cada proveedor); una memoria anterior, sin esa lista, se importa igual.

- **Dónde está:** IndexedDB de este navegador (base `gama-talla-panel`, versión 2: se **añaden** `proveedores`,
  `asociaciones` e `historial`; lo anterior no se toca). Separada por proyecto, usuario y proveedor. Se conservan
  los últimos 20 registros de historial por color.
- **Límites:** no viaja sola entre navegadores ni equipos (se exporta) y se pierde si se borran los datos del
  navegador. Las huellas de un PDF son de los píxeles que descodifica ese navegador: en otro podrían no ser
  idénticas y la foto quedaría como parecida, por confirmar. Una pestaña con una versión anterior del panel debe
  recargarse para volver a guardar.
- **De otro proyecto o usuario:** las relaciones entran **«por vincular»** (sin UUID) y el historial no se importa.
  Un borrador de otro proyecto o usuario llega sin destinos, operaciones ni relaciones pendientes.

### Importar chat exportado (24)

**«Importar chat exportado»**, junto a «Pegar varias publicaciones», prepara publicaciones a partir de una exportación de
WhatsApp **con sus archivos**: se carga, se elige el periodo, se revisa qué foto va con qué descripción y **«Añadir al
lote»** incorpora solo lo marcado. Después se sigue como siempre: «Guardar lote como oculto» crea y «Novedades y
diferencias» actualiza. Todo se lee en este navegador; revisar no escribe en Supabase. Archivos: `exportacion-chat.js`
(lógica), `leer-zip.js` (ZIP), `importar-chat.js` (pantalla). Sin dependencias, tablas ni migraciones.

**Qué se puede elegir:** el ZIP exportado, la carpeta (donde el navegador lo permita) o, a la vez, el TXT y sus archivos.
Si hay varios TXT con mensajes se pregunta cuál es el chat. En cualquier momento se pueden añadir más archivos.

- **Mensajes:** encabezados de iPhone («[23/11/26, 5:26:35 p. m.] Nombre: …»), Android («23/11/26, 5:26 p. m. - Nombre:
  …») y copiados, con marcas Unicode y espacios especiales. Manda un solo formato: una línea citada con otro es texto.
  Se conservan los saltos y el mensaje original («Mensajes originales»). Los avisos de WhatsApp, los mensajes eliminados y
  los saludos no son productos: quedan al final, a la vista, con «Tratarlo como una descripción».
- **Fechas:** las escritas en cada mensaje; nunca la del archivo ni la de hoy. El orden día/mes se demuestra (un número
  mayor que 12 o la fecha del nombre de los adjuntos); si no, hay que confirmarlo antes de añadir nada. La **zona
  horaria** (Colombia, propuesta) solo sirve para reconocer el mismo mensaje en otra exportación. Con publicaciones de
  ese chat ya en el lote, no se cambian.
- **Periodo:** un día, un rango y, si hay varios, los remitentes. Un grupo que se sale del periodo (o cruza la medianoche)
  lo dice y no se añade hasta elegir «Incluir también lo de fuera» o «Usar solo lo del periodo».
- **Recuentos:** mensajes, fotografías, imágenes omitidas, publicaciones, modelos leídos y colores van por separado.

**Archivos.** Cada referencia se busca por su **nombre exacto** (en cualquier carpeta y con otra normalización Unicode).
El orden, la cercanía o el número de miniatura no prueban nada. Se distingue:

- **Referenciado sin archivo**; **imagen omitida** (conserva su lugar y nunca recibe otra foto); **varios archivos con el
  mismo nombre** (se elige; si son idénticos, hay una acción para todos); **no es una foto** (se mira su contenido);
  **formato no admitido** (HEIC, GIF…); **sin referencia en el texto** y **rechazado** (por su ruta, cifrado, tamaño…).
- **PDF:** «Llevar a «Importar catálogo PDF»», donde su papel se decide como siempre. Vídeos y otros: se listan, no se usan.

**Grupos: lo exacto y lo propuesto.** Un mensaje con descripción y foto es una relación **exacta**. Varias fotos seguidas
sin texto y después una descripción (en un mensaje o en la última foto) son una **propuesta**: no se usa hasta «Sí, van con
esta descripción»; «No corresponden» deja cada cosa por su lado.

- **Regla de proximidad** (`PROXIMIDAD` en `exportacion-chat.js`): mismo remitente, mensajes **seguidos** (nada en medio: ni
  avisos, ni otro remitente, ni un vídeo), hasta 120 s entre fotos, 180 s de la última foto a la descripción, 10 minutos en
  total y 20 fotos. Las omitidas cuentan como huecos en su lugar.
- El mismo texto en varias fotos, o la misma marca, **no** une nada. Una foto con descripción propia la conserva.
- **Varias fotos en un grupo:** hay que decidir cada una: *Otra foto del mismo color*, *Otro color de la misma zapatilla*,
  *Otra zapatilla* o *No corresponde* (una a una, todas a la vez o las elegidas). La primera abre la zapatilla; «Poner
  primera» la cambia. Entre publicaciones: *Otra zapatilla*, *Otro color…* u *Otras fotos del mismo color que la n.º…*.
- **Correcciones:** elegir fotos o publicaciones y separar, mover, unir, excluir o clasificar varias a la vez; cambiar la
  descripción por otra cercana. Ningún mensaje ni foto se pierde al corregir.
- **Datos:** los lee el lector de siempre con el perfil del lote. Una descripción que cubre varios colores **propone** sus
  tallas y su precio; la propia de un color conserva los suyos. Público y tallas no se deducen entre sí; «HUGO BOSS» sola
  deja el modelo pendiente. Los importes «por caja» se muestran condicionados y ninguno se elige solo; si el único es
  condicionado, el precio queda vacío y «Revisar». Lo corregido a mano no se pisa. Nada confirma disponibilidad ni agota.
- **Solo zapatillas (24):** este flujo es para zapatillas. Lo identificado como otro artículo (bolsos como «TOTE DIOR»
  o «TULA LV», relojes, ropa, perfumes…) **no está en ninguna vista ni se puede añadir**: queda en **«Excluidos (N)»**, al
  final de la revisión, con su motivo y **«Es una zapatilla: restaurar»**. «Excluir: no es una zapatilla» (por
  publicación o en bloque) lo manda allí. Lo dudoso («DIOR» a secas) queda en «Por revisar» y **no se añade** hasta
  marcar «Clasificación: Calzado». La marca no decide nada. Las fotos sin descripción se clasifican con el texto
  propuesto, sin confirmar la propuesta, y se dice («Según la descripción propuesta, todavía sin confirmar»). Las
  palabras propias del chat están en `RE_OTROS_CHAT` (`exportacion-chat.js`); el clasificador del PDF no cambia.
- **Vistas:** Calzado, Por revisar, Archivos o asociaciones pendientes y Todas (todas sin las excluidas). Es el
  clasificador del PDF y, además: unas tallas numeradas sin EU ni palabra de calzado, con alguna menor de 34, quedan «Por
  revisar» (prendas).

**Seleccionar e incluir (24).** Cada publicación tiene **«Seleccionar»** (para gestionar en bloque: unir, eliminar,
excluir…) e **«Incluir en el lote»** (preparada para incorporarse); solo el botón **«Añadir al lote (N)»** incorpora.
Seleccionar nunca autoriza añadir. **«Añadir esta publicación al lote»** incorpora SOLO esa (con sus relaciones ya
confirmadas), sin tocar las marcas ni las decisiones de las demás; si le falta algo, lo dice en ella.

- **Barra en el pie del diálogo:** lo incluido y lo que está por decidir, «Ver la primera por decidir», «Seleccionar todo:
  N publicaciones de esta vista» (también las que aún no se pintan por «Mostrar más»; respeta periodo, remitentes y vista,
  y al cambiar de vista la selección se limita a lo que se ve), «Quitar selección», «Eliminar seleccionadas (N)»,
  «Deshacer la eliminación» y «Añadir al lote (N)». Está fuera del área que se desplaza: no tapa nada ni se mueve.
- **Añadir la selección:** con publicaciones seleccionadas, la barra dice «N seleccionadas · M listas · P pendientes · Q ya
  incorporadas» y su acción principal es **«Añadir seleccionadas listas (M)»** (en celular, «Añadir listas (M)», con el
  nombre largo para lectores de pantalla). No hace falta marcar «Incluir en el lote» una a una: la selección de la vista
  (también lo no pintado) se analiza como un conjunto, sin tocar ninguna marca. Una que va con otra publicación cuenta
  como lista si esa otra está en el lote o también está lista en la selección; si no, queda pendiente y lo explica
  («Va con la publicación N, que no está seleccionada ni en el lote»). Se añaden solo las listas (por el mismo proceso,
  con sus protecciones); las pendientes siguen seleccionadas con su motivo a la vista; las ya incorporadas no se repiten;
  solo las tratadas pierden su marca y su selección (las marcas «Incluir» de otras no se tocan). El resultado lo dice la
  barra, con «Ver pendientes» (recorre las pendientes una a una) y «Ver en el lote»; no se navega sola. Sin ninguna lista,
  el botón sigue respondiendo y explica los motivos más frecuentes. Seleccionar, por sí solo, no añade nada.
  La barra dice también lo que se creará: «→ 1 ficha nueva, 8 colores y 9 fotos».
- **Lectura de formatos reales (lector común):** «$100,000» y «95,000 COP» son 100000 y 95000 (la coma de miles solo con
  «$», «COP» o «pesos» y grupos de tres cifras: «40,5» sigue siendo una talla y «38,39,40» una lista; «Precio 100,000» sin
  «$» no se adivina). «TALLA EUR 36 AL EUR 44» y «36 EUR AL 44 EUR» son 36 a 44 (la unidad repetida no corta el rango ni
  queda «AL» en el modelo). «DAMA Y CABALLERO» es Unisex. La dirección del local («Centro Comercial MIAMI local 48»,
  «C.C. …, Local 5», «Bodega 12») se omite. Con dos marcas en la línea gana la que va primero («NIKE JORDAN RETRO 1» es
  Nike, modelo «JORDAN RETRO 1»; «JORDAN RETRO 4» sola es Jordan). Leer un importe no es aceptarlo: «Precio al por mayor
  $100,000» se lee, pero su condición se conserva y un único importe condicionado sigue quedando «Revisar».
- **Agrupación por modelo (antes de crear fichas):** ocho publicaciones del mismo modelo no son ocho fichas. La sección
  «Agrupación por modelo» (abierta de entrada) muestra cada modelo con varias publicaciones: nombre principal, público,
  «N publicaciones → 1 ficha con N colores propuestos · F fotos», el motivo, y cada color propuesto con su miniatura,
  su publicación, su color (o «sin nombre de color (por revisar)»: se numera solo en pantalla, nunca se guarda «Color 1»),
  sus tallas y su precio del proveedor con su condición. Por cada uno: «Ver publicación» y «Separar»; por modelo,
  «Deshacer la agrupación». En cada publicación se dice con qué ficha va («Va como otro color en la ficha de la
  publicación N») y se puede «Separar de su modelo» / «Volver a agrupar».
  - **A, automática:** mismo modelo, marca y público, sin importar mayúsculas, espacios, signos ni formato («RETRO 1»,
    «Retro-1», «AirMax90» = «Air Max 90»). El precio y las tallas no deciden el modelo.
  - **B, automática:** nombres que confirmaste como el mismo modelo **para el proveedor de la entrega** (equivalencias).
  - **C, solo propuesta:** parecidos sin confirmar (una palabra de más como «JORDAN», una letra cambiada, sin público, un
    nombre genérico como «NIKE RETRO», o publicado con otra marca). «¿Mismo modelo?» con las dos miniaturas, el motivo y
    el **nombre principal** a elegir; «Unir: es el mismo modelo» o «Son modelos distintos». Nunca se unen solos.
  - **Nunca se juntan ni se proponen juntos:** otro número (Retro 1 / Retro 4), HIGH/MID/LOW, versiones (OG, V2…), otro
    público (Hombre / Dama / Unisex) u otra marca sin relación.
  - **Públicos, por grupo:** cada grupo cuenta los públicos conocidos de TODOS sus miembros y de su nombre principal. Una
    publicación sin público se puede unir (confirmándolo) con un grupo de un público; después ese grupo ya es de ese
    público y no se propone ni se une con otro (una propuesta pintada antes se vuelve a comprobar al pulsarla: «Esa
    propuesta ya no está disponible»). Al unir, el nombre principal solo se elige entre los nombres de ese público. Una
    unión antigua (de un borrador o respaldo) que juntaría públicos distintos no se aplica: se señala con «Revisar» y
    «Quitar esa unión»; las fichas ya creadas no se tocan.
  - **Quedan fuera** (cada una en su ficha, como antes): una relación decidida a mano, una separada, una cuya foto ya está
    relacionada con el inventario (se resuelve en «Novedades y diferencias»: no se da de alta otra vez) y lo excluido.
  - **Por revisar** (no se añade hasta decidirlo): la **misma foto** que otra publicación del modelo (puede ser una
    actualización con otro precio, no otro color: «Es otro color», «Separar» o eliminar de la revisión la que sobre) y lo
    que superaría el máximo de colores por zapatilla (el del catálogo): se dice, no se trunca.
  - **Cómo se añade:** cada publicación sigue siendo un color con su mensaje, procedencia, fotos (en su orden), tallas,
    precio del proveedor y condición, venta y correcciones a mano; nunca se copia el precio de otro color. Es la relación
    «otro color de la misma zapatilla que la publicación N», pero la N la decide lo que se añade: la primera del modelo que
    ya esté en el lote o, si no, la primera de la selección (o de las marcadas «Incluir»). Seleccionar 3 de 8 añade esas
    3; las otras 5 no se tocan y, añadidas después, se suman a la misma ficha. Con un nombre principal elegido (B o unión
    confirmada), la ficha lo toma al crearse como corrección a mano; cambiar después la regla no toca fichas ya añadidas.
  - **Equivalencias del proveedor:** se guardan en este navegador (IndexedDB `modelos`, versión 4 de la base) por
    proyecto, usuario y proveedor estable (el del perfil o el elegido en «Novedades»); con el Perfil general no se usan ni
    se guardan. Se consultan, corrigen («Usar … como principal», «Quitar …») y quitan en «Equivalencias de nombres de
    «Proveedor»». Son aparte de la memoria de fotos de la etapa 23: reconocer un nombre no identifica un color. Las
    decisiones de la revisión (separadas, uniones, distintos, «es otro color») van en el borrador y en el respaldo.
    Una equivalencia que mezcla públicos (p. ej. de una versión anterior o importada) **no se aplica** y se señala; en una
    de un público, los nombres sin público no se usan para agrupar solos (no se impone un público: se confirma en la
    revisión) y al recordar una unión solo se guardan los nombres de ese público.
  - **Respaldo de las equivalencias:** van en «Exportar memoria» (Novedades → Memoria de reconocimiento), con su proveedor
    estable, nombre principal y alternativas. «Importar memoria» las revisa antes: nuevas, ya están, en conflicto (mismo
    proveedor y algún nombre en común con una regla distinta: «Conservar la de este navegador» —por defecto— o «Usar la
    del archivo») y contradictorias (no se importan). Se comparan por el identificador del proveedor, nunca por nombres
    parecidos, y se guardan en el proyecto y usuario de la sesión. Importarlas no cambia el catálogo, las fichas ni las
    relaciones de fotos.
  - **Si no se pueden leer las equivalencias de este navegador:** una lectura fallida no es «cero equivalencias» (ni
    vale la lista leída antes). «Exportar memoria» no descarga nada y lo dice (un respaldo sin ellas estaría
    incompleto); la sección lo indica mientras dure. Al importar un archivo **con** equivalencias, la revisión queda
    pendiente («no se pueden comparar»), «Importar» se desactiva y no se escribe nada; el archivo sigue elegido y «Volver
    a comprobar» compara con lo leído en ese momento y presenta los conflictos reales. «Importar» vuelve a leerlas antes
    de escribir: si fallan, se detiene; si cambiaron desde la revisión, la presenta de nuevo (lo elegido en cada
    conflicto que sigue igual se conserva). Una memoria anterior sin equivalencias se importa igual, y un navegador
    limpio (lectura correcta y vacía) las recibe como nuevas.
  - **Una misma condición en varios colores:** si los colores de una ficha traen un único precio con la misma condición
    («precio al por mayor»), la ficha ofrece «Usar el precio «…» de cada color (N)»: cada color toma SU importe (100.000 y
    95.000 siguen distintos) y cuenta como elegido a mano. Sin esa decisión, un importe condicionado no se toma solo.
- **Lote por páginas:** con más de 12 fichas (o más de 30 colores), el lote se pinta por páginas de hasta 12 fichas y 30
  colores, con «Página anterior/siguiente» arriba y abajo y el índice plegado «Todas las fichas (N)» (estado y errores de
  cada una, para ir a cualquiera). Solo los formularios de la página visible están en la página; todo lo demás sigue en el
  lote: lo escrito se guarda al escribir (cambiar de página no pierde nada), validar y guardar cuentan **todas** las
  fichas, y un error lleva a la página de su ficha y a su campo. Cambiar de página también funciona mientras se añaden
  las fotos o se guarda. Durante una incorporación larga, cada ficha se repinta como mucho cada 150 ms (no una vez por
  foto). Medido con datos ficticios (200 publicaciones con foto): ver «Pruebas».
- **Ancla al repintar:** la publicación que empieza dentro del área visible (no la que solo asoma arriba, que puede cambiar
  de alto al pasar a «En el lote»).
- **El lugar se conserva:** marcar, seleccionar, incluir, eliminar, excluir o añadir repinta la revisión y vuelve a poner
  la publicación con la que se trabajaba (o una vecina, si desaparece) a la misma altura del área que se desplaza
  (`#importador-cuerpo`; no la ventana). Añadir **no** lleva a las fichas: lo informa la barra y **«Ver en el lote»** es
  la navegación expresa. El ajuste automático del navegador («scroll anchoring») se desactiva ahí para no compensar dos
  veces; lo fijo arriba (lo seleccionado) reserva su altura como margen de desplazamiento.
- **Eliminar de esta revisión:** por publicación o en bloque, sin cadenas de confirmación. No borra mensajes, archivos,
  Storage ni productos, y lo ya añadido al lote **se queda en el lote** (se dice cuántas). Las decisiones de cada una se
  conservan: **«Deshacer»** (hasta 10 eliminaciones) las devuelve tal cual. Se guarda en el borrador (`eliminados`,
  `deshacer`). Una relación con una publicación eliminada se bloquea con su explicación.

**Añadir al lote.** Nada viene marcado. «Incluir las de calzado sin dudas» solo marca las que no tienen nada por
decidir ni fotos que falten (nunca las excluidas ni las dudosas).
Se crean las fichas y colores en el lote abierto (nunca lo reemplaza) y las fotos se leen y optimizan de una en una.

- **Sin duplicar:** cada color guarda de qué mensajes sale (`c.chat`); pulsar dos veces o recargar la exportación no repite.
- **Detener, cerrar o recargar a mitad:** las que faltan quedan anotadas; la ficha **no se guarda** hasta «Completar en el
  lote» o «Seguir sin esas fotos». La regla vale **también en «Novedades y diferencias»**: una publicación del chat con fotos
  por añadir (o aún preparándose) no actualiza una zapatilla existente —no se sube ni se envía nada y la ficha no pasa a
  «aplicada»—; la tarjeta lo dice y se desbloquea al completarlas o al elegir «Seguir sin esas fotos». Se comprueba en cada
  momento (durante el proceso, tras detenerlo y al recuperar el borrador), porque sale de lo anotado en el color.
- **Omitidas o sin archivo:** se puede añadir la publicación sin foto; cuando aparezca (otro archivo u otra exportación)
  «Completar en el lote» la suma al mismo color.
- **Máximo de fotos por color** (el compartido, `GamaTallaFotos.LIMITES.fotosPorColor`, 12): vale igual al añadir desde la
  revisión y al «Completar en el lote». El espacio es **de cada color**: el máximo menos lo que ya tiene y menos lo que el chat
  tiene reservado para entrar (lo ya encolado cuenta; no se cuenta dos veces). El botón ofrece solo lo que cabe, y un aviso dice
  cuántas fotografías recuperables no caben. Antes de **insertar cada foto** el espacio se comprueba otra vez (el color pudo
  llenarse mientras tanto). Las que no caben **no se añaden ni se descartan, y no crean otro color ni otra zapatilla**:
  conservan su procedencia, siguen a la vista (nota del color y revisión del chat) y quedan *pendientes* (bloquean guardar y
  actualizar, con «Seguir sin esas fotos» como salida) si ya lo estaban, o *anotadas* como omitidas (no bloquean) si llegaron
  ahora. La salida es quitar fotos del color para hacerles lugar y volver a «Completar en el lote», o seguir sin ellas. Los
  avisos no anuncian «fotos añadidas» si alguna quedó fuera. Al cambiar las fotos de un color (a mano, al optimizarse o al
  quitarlas) la sección del chat se vuelve a pintar, y el botón refleja el espacio real.

**Reimportaciones.** La identidad de un mensaje es la huella de su instante, remitente, texto y turno entre los iguales de
ese instante: no depende del nombre o prefijo del archivo, la posición ni el ZIP, y es la misma con la foto que omitida.
Otra fecha, precio o tallas es **otra publicación**, aunque repita la foto (se avisa). Se guarda en IndexedDB
(`mensajes`, base en versión 3, aditiva; por proyecto y usuario; sin textos, teléfonos ni fotos) y se distingue:
**recibida** (estaba en una exportación), **preparada** (en un lote que aún existe; solo se anota si el borrador se guardó) y
**confirmada** (con el resultado comprobado de su operación). Una preparada en otro borrador, confirmada o posiblemente
repetida se señala y pide «Añadirla de todas formas». Es **procedencia**, aparte de la memoria de reconocimiento (23): un
mensaje no es un producto. Si una foto ya está en esa memoria, la revisión lo dice y se decide al comparar.

**Borrador y respaldo.** Se guardan el TXT (una vez), la lista de archivos con su tamaño y huella, los grupos y las
decisiones. **El ZIP y sus fotos no se guardan**: tras recargar hay que volver a elegir la exportación (el ZIP, la carpeta o los
archivos) y se comprueba que cada foto sea la misma (tamaño y, al leerla, SHA-256); otra con el mismo nombre no se usa en
silencio. Lo ya añadido al lote sí conserva sus fotos. El respaldo lleva el TXT (clase «chat»): **contiene los nombres y
mensajes del chat**; un panel anterior a esta etapa no lee un respaldo que lo incluya. Las pestañas abiertas antes de
actualizar deben recargarse.

**Límites:** ZIP de hasta 1 GB y 20.000 archivos (4 GB declarados en total; una entrada de más de 1 MB no puede crecer más de
200 veces); TXT de 12 MB y 50.000 mensajes; hasta 4.000 archivos en la revisión; fotos y PDF, los límites de siempre (15 MB y
40 MB). El ZIP se lee por partes: índice y entradas de una en una, con comprobación de ruta, tamaño y CRC, y con **«Cancelar»**.
Miniaturas bajo demanda (2 a la vez, 160 en memoria, las demás se liberan) y 30 publicaciones por tramo. Una miniatura vale solo
para el archivo (la fuente) con que se hizo: al abrir **otra exportación** se liberan todas, se descartan las que estaban a medias
(aunque terminen tarde) y se anula la comprobación de fotos en curso, porque sus archivos reutilizan los identificadores a1, a2…
Al volver a elegir **la misma** exportación se conservan las decisiones, las fichas y las fotos ya añadidas, y las miniaturas se
rehacen con los archivos recién elegidos. Descomprimir
necesita `DecompressionStream` (Chrome y Edge 103, Firefox 113, Safari 16.4); sin él, se descomprime fuera y se elige la carpeta.

### Un solo envío por ficha al guardar el lote (24)

«Guardar lote como oculto» es un botón de tipo «submit»: su clic llama a `guardarLote()` y, si el botón sigue activo al
terminar el clic, el formulario envía «submit», que también lo llama. Tras **recuperar un borrador** (recargar y
«Continuar el borrador») las capacidades del servidor (forma de la muestra y duración) aún no se conocían, y
`guardarLote()` las esperaba **antes** de marcarse como en curso: la segunda llamada entraba en paralelo y cada ficha
salía dos veces (con la misma operación, o con otra que el servidor rechazaba con 409/422). Se comprobó con los
eventos, las sondas de capacidad y la operación de cada envío; ocurría también en las entregas anteriores. Ahora el
guardado se reserva antes de cualquier espera: el segundo disparo no hace nada (y el botón queda inactivo, así que ni
siquiera hay «submit»). Sin la migración del plazo, una ficha que pide días no se guarda sin ellos: se dice antes.

### Duración de la publicación (24)

Cada zapatilla (completa, con sus colores) puede publicarse **«Sin vencimiento»** u **«Ocultar después de [N] días»** (N
de 1 a 365 **con hasta dos decimales**; sin ceros, negativos, exceso de decimales ni desbordamientos). Es independiente de
la vigencia de las tallas. Módulo común: `plazo.js` (validación, hora del servidor, estado y campo). La regla la aplica el
servidor (migraciones `20261126010000_plazo_publicacion` y `20261128010000_plazo_decimal`, ver `supabase/ESQUEMA.md`):
funciona con el panel cerrado y el computador apagado.

- **Días con decimales:** se admiten coma o punto como separador («2,5» y «2.5» son lo mismo) y hasta dos decimales. Un día
  son siempre 24 horas transcurridas: 2,5 días = 60 horas exactas; 2,25 = 54 horas; 1,01 = 24 horas, 14 minutos y 24
  segundos. El campo lo dice al escribir («Equivale a 60 horas.»). Nada se trunca ni se redondea: «2,555», «0,5» o
  «365,01» se rechazan con un mensaje claro y no se envía nada. Lo escrito se conserva tal cual en el formulario, los
  borradores y los respaldos; lo que se envía es un número inequívoco (2.5, 2.25), y lo leído se presenta con coma
  («2,5 días»). Se compara por valor: «2,5» y «2.5» no cuentan como un cambio.
- **Una operación por acción (editor):** guardar, guardar y publicar, publicar, ocultar, retirar, restaurar, iniciar un
  nuevo plazo y comprobar un resultado toman una **reserva** al pulsarse, antes de cualquier espera (la comprobación de
  días decimales, la sesión, la escritura), y desactivan los controles hasta terminar. Un doble clic, o un clic junto con
  el envío del formulario (Intro), no envían una segunda escritura. La acción que delega en otra (guardar y después
  publicar; comprobar una respuesta perdida y después publicar) le pasa su reserva: entre ambas no cabe otra operación.
  Solo la libera quien la tomó, en todas las salidas (validación, días no admitidos, lectura fallida, error, fin). Cada
  operación recuerda su formulario: una respuesta tardía (por ejemplo, tras cerrarse el formulario al perder la sesión y
  abrirse otro) no cambia ese otro formulario ni libera su reserva. El reintento de una respuesta perdida usa la misma
  operación.
- **Servidor que solo admite enteros:** la columna sola no lo demuestra. El panel consulta (solo lectura)
  `fn_plazo_capacidades`; sin ella (un servidor con `20261126010000` pero sin `20261128010000`), el campo lo dice («Este
  servidor todavía solo admite días enteros…»), admite enteros y **no envía una fracción** (ni la convierte en entero):
  el editor, el nuevo plazo y el importador la marcan con la explicación. Si no se puede comprobar (sin red), tampoco se
  envía y se pide reintentar.

- **Dónde se elige:** en la ficha del editor («Publicación en la tienda»), en cada ficha nueva del importador y en
  «Ajustes para varias fichas» («Sin cambiar», «Sin vencimiento» o días; solo las fichas elegidas, y las cambiadas a mano
  se conservan). Nunca se aplica a productos existentes sin elegirlo (Novedades no la envía).
- **Cuándo corre:** guardar (también oculta) no consume días. El plazo empieza cuando el servidor confirma la publicación,
  con SU hora; cada día son 24 h. Reintentar la misma operación no lo reinicia ni lo extiende. Editar nombre, precio, fotos
  o tallas, reimportar o actualizar el inventario no lo renuevan; cambiar la duración de una publicada tampoco mueve su
  fecha límite (se avisa).
- **Acción expresa:** «Iniciar un nuevo plazo ahora» (publicada) o «Volver a publicar con este plazo» (vencida), con la
  duración elegida o «Sin vencimiento». Exige lo mismo que «Publicar» (público y un mismo color visible con foto y talla
  activa); si falta algo, lo dice y no cambia nada (ni duración, ni fecha límite, ni versión, ni tallas). En la tarjeta, una vencida lleva «Volver a publicar…», que abre su ficha en esa
  sección. Ocultar a mano es inmediato. Quitar la duración de una vencida no la republica.
- **Presentación (hora de Colombia):** «Publicado en la tienda» + «Hasta el … · quedan …» o «Sin vencimiento.»;
  «Oculto por vencimiento» + «Su publicación terminó el …»; una oculta con duración: «Al publicarla: N días…». El tablero
  vuelve a leer el catálogo al llegar la fecha límite más próxima. «Con elementos ocultos» incluye las vencidas.
- **Tienda:** `catalogo_publico` ya no las devuelve. Una pestaña abierta vuelve a consultar al llegar la fecha límite
  (y al volver a ella); la caché y el modo consulta tampoco presentan como vigente lo vencido. La hora se mide con
  `fn_hora_servidor` (desfase guardado con la caché). Un producto del carrito que deja de estar publicado se retira con
  el aviso «ya no están publicados en la tienda: …» (antes decía «agotados» para todo); un fallo de red no toca el carrito.
- **Sin la migración:** el panel lo detecta (columna inexistente) y bloquea el campo con el aviso; no presenta nada como
  programado. Si se pidió una duración y el servidor no la guardó, se dice.
- **Confirmar un guardado con duración:** la prueba es el registro leído tras confirmar la operación (también al comprobar
  una respuesta perdida, cuya respuesta reconstruida no trae ninguna bandera). Se distingue: guardada; base sin la columna
  (falta la migración); lectura fallida («No pudimos leer la zapatilla para comprobar la duración»: no se afirma nada ni
  se bloquea el campo); y valor distinto del pedido (se dice cuál quedó). Nunca se repite la escritura para averiguarlo.

### Publicar u ocultar desde la tarjeta del modelo (22)

En la fila de cada modelo del tablero, entre **«Editar»** y **«Seleccionar tallas»**, hay un botón que
publica u oculta **el modelo completo** (no un color) sin abrir el editor y sin confirmaciones
adicionales:

- **Qué muestra:** **«Publicar»** si el modelo está oculto y **«Ocultar»** si está publicado. Sale del
  estado de publicación del producto (`activo`), no del de sus tallas. Un modelo **retirado** no lleva el
  botón: ni se publica ni se restaura por accidente (se restaura desde «Editar»).
- **Cómo escribe:** solo con `fn_admin_estado_producto`, la misma vía del editor: permiso de
  administrador, control de versión (la que cargó el tablero), identificador de operación y las
  validaciones de publicar (público, y un mismo color visible con foto y talla activa). No hay otra
  escritura, no completa datos ni activa tallas o colores para poder publicar.
- **Publicar y ocultar no tocan la disponibilidad:** conservan colores, fotos, tallas, precios e
  historial; no marcan tallas como agotadas ni renuevan o confirman vigencias.
- **Mientras se procesa** el botón dice «Publicando…» u «Ocultando…» y el resto del tablero queda
  ocupado: un segundo clic (o doble clic) no envía nada más.
- **El resultado está junto al modelo** (un aviso dentro de su tarjeta, con «Cerrar aviso») y se anuncia
  también en una región accesible (`role="status"`), sin avisos fijos arriba ni cambios de foco que
  provoquen saltos. El estado y el texto del botón cambian solo cuando el servidor confirmó. Se conservan
  la posición, la búsqueda, el filtro y la selección de tallas; el foco sigue en el botón.
- **Si falta algo para publicar**, la tarjeta dice qué («Para publicarla falta: …»), el modelo sigue
  oculto y no cambia nada.
- **Si el modelo deja de verse por el filtro activo**, se queda en un lugar cercano y el aviso aparece
  junto al modelo vecino («… ya no aparece con el filtro «…»; te dejamos junto a «…»»).
- **Conflicto de versión:** si otra edición se guardó antes, no se cambia nada, se carga el estado actual
  y se puede volver a pulsar.
- **Respuesta perdida:** antes de permitir un reintento se lee el producto y se compara su
  `ultima_operacion` con la de ESTA operación. Que el estado actual coincida con el deseado no basta
  para anunciar el éxito. Si no se puede confirmar, el aviso ofrece **«Comprobar otra vez»** y
  **«Reintentar»** (la misma operación: si ya se aplicó, el servidor no la repite) y el botón principal
  queda deshabilitado hasta resolverlo. Si el producto cambió por otra operación, se carga su estado real y
  no se anuncia éxito.
- **Sesión vencida o permiso perdido:** se comprueban antes de escribir y al recibir el error, con el
  mismo tratamiento que el resto del tablero.
- **Celular:** hasta 479 px, «Editar» y «Publicar» comparten fila y «Seleccionar tallas» ocupa la
  siguiente, a todo el ancho (áreas táctiles de al menos 44 px); sin desbordes.

### «Cómo mostrar los colores» en «Ajustes para varias fichas» (24)

En el importador, «Ajustes para varias fichas» incluye **«Cómo mostrar los colores»**: «Sin cambiar» (elegido al
principio), «Círculo de color» o «Foto de la zapatilla», con la explicación «Cada color usará su propia foto principal».
Es el mismo dato que «Cómo mostrar este color» de cada color (abajo) y se guarda igual, en `forma_muestra`.

- **A quién:** a todos los colores de las fichas editables marcadas en «Fichas que recibirán los ajustes» (independiente de
  «Incluir en el guardado»), también los que no están abiertos en el selector de colores y los de fichas de otras páginas.
- **«Sin cambiar»** conserva la presentación de cada color (una mezcla de foto y círculo sigue igual). Elegir expresamente
  «Círculo» o «Foto» sustituye la presentación de esos colores. Se trata aparte del normalizador de cada color (que
  convierte cualquier valor distinto de «foto» en «círculo»): «Sin cambiar» nunca se convierte en «círculo».
- **Solo la presentación:** no borra ni cambia fotos, el tono del círculo (se conserva por si se vuelve al círculo) ni
  ningún otro dato. Puede aplicarse sola (los demás ajustes en «Sin cambiar» o vacíos); cuenta para «Elige al menos un
  ajuste». Repetirla no duplica ni acumula nada.
- **Sin foto:** un color sin foto principal puede quedar en «Foto»: muestra el círculo hasta que se le añada una (como
  hasta ahora); el resumen dice cuántos siguen sin foto. Al añadir una foto o cambiar la principal, la miniatura la sigue.
- **Resumen:** el modo aplicado y cuántos colores de cuántas fichas («presentación de los colores «Foto de la zapatilla»
  en 5 colores de 2 fichas»).
- **Borradores y respaldos:** se conservan la elección del lote y la presentación de cada color. Los borradores y
  respaldos anteriores (sin esta elección) abren en «Sin cambiar».
- **Servidor sin `20261117010000_forma_muestra_color`:** el control queda bloqueado con la explicación; si se intenta
  aplicar, se marca y no cambia ninguna ficha.

## Cómo mostrar cada color (18)

En el editor y en el importador, cada color tiene **«Cómo mostrar este color»**, con vista previa:

- **Círculo de color**: muestra el **tono del círculo**: un recuadro que abre el selector de color
  del navegador, el hexadecimal (#E8DCC8) y la vista previa. Elegir con el recuadro escribe el
  hexadecimal; escribir uno válido actualiza el recuadro. Mientras escribes no se marca error; al
  salir del campo se avisa si está incompleto y «e8dcc8» se normaliza a «#E8DCC8». **«Usar color
  automático»** deja el tono vacío (la tienda usa su paleta para nombres simples o un círculo
  neutro). Un color en automático se abre y se guarda en automático: el gris inicial del recuadro
  nunca se guarda por sí solo.
- **Foto de la zapatilla**: la miniatura es la foto principal del color; si cambias la principal,
  cambia la miniatura. No se sube nada nuevo. El tono se conserva (plegado) por si vuelves al círculo.

En «Ver detalles» se pueden mezclar círculos y miniaturas. Un color en «foto» que se queda sin fotos
se muestra con su círculo; el editor y el tablero lo avisan. Se guarda **por color** en Supabase
(`variantes.forma_muestra`, migración `20261117010000_forma_muestra_color.sql`); los registros
antiguos quedan en «círculo». Un servidor sin esa migración bloquea la opción y lo dice.

### Probarlo a mano contra el Supabase LOCAL (18)

`admin/config.js` y `config.js` pueden apuntar al proyecto remoto `gama-talla-dev`. Para probar el
importador sin tocarlo, `scripts/entorno-local.mjs` sirve el repositorio en **otro puerto (8770)** y
entrega a la tienda y al panel la configuración del Supabase **local**, generada al vuelo: tus
`config.js` no se leen, no se sirven y no cambian. Antes de servir o escribir comprueba que la API sea
`127.0.0.1`, que responda, que tenga la migración `20261117010000` y que la CSP del panel la permita.

```powershell
npx --yes supabase@3.0.0 start -x realtime,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
npx --yes supabase@3.0.0 migration up            # solo si falta 20261117010000 en el local
$env:GT_CLAVE_LOCAL = "<contraseña inventada, 12+ caracteres>"
node scripts/entorno-local.mjs --crear-admin prueba@gamaytalla.test
node scripts/entorno-local.mjs --fotos "C:\Users\kevin\Documents\Revisiones_Gama_Talla\fotos_prueba_18"
node scripts/entorno-local.mjs                    # deja el servidor en marcha; Ctrl+C para detenerlo
```

- Panel: **http://127.0.0.1:8770/admin/** · Tienda: **http://127.0.0.1:8770/?intro=no**
- Cómo saber que es el entorno local: el título de la pestaña empieza por **«[LOCAL]»** y abajo a la
  izquierda aparece la etiqueta **«LOCAL · 127.0.0.1:54321»** (dentro de una ventana modal, como el
  importador o «Ver detalles», la tapa la ventana; el título sigue a la vista). En las herramientas
  del navegador (Red), las peticiones van a `127.0.0.1:54321` y nunca a `*.supabase.co`.
- `http://127.0.0.1:8765` (el de `abrir-panel.ps1`) **sigue usando tus `config.js` reales**: no lo uses
  para esta prueba.
- Al terminar: `node scripts/entorno-local.mjs --limpiar` borra del Supabase local las zapatillas
  creadas por los administradores ficticios de este script (con sus fotos de Storage) y esos usuarios.

### Quitar fotos en el editor (18)

Cada foto tiene **«Quitar foto»** (teclado y celular), en cualquier estado. En una galería guardada,
la retirada se confirma **al guardar** («Quitaste 1 foto guardada: se retira de la galería al
guardar») y «Cancelar» conserva la galería guardada. Si quitas la principal, la siguiente pasa a ser
la principal y la miniatura del selector. Sin fotos, el color no se puede publicar y la tienda usa
su círculo. Storage: tras un guardado confirmado (o al descartar el formulario) se borran solo los
archivos **subidos en esa edición que nunca estuvieron en una galería guardada**, después de
comprobar que ninguna galería los usa. Los que estuvieron en una galería guardada quedan en
«Archivos sin usar», que pide confirmación. Una subida que termina después de quitar su foto no la
devuelve al formulario.

## Público en la tienda (17)

- El editor tiene el grupo **«Público en la tienda (obligatorio)»**: Hombre, Dama o Unisex. Al crear
  no hay ninguna opción marcada y ya no existe «Dejar sin asignar». Sin elegirlo no se guarda (tampoco
  con «Guardar oculta») ni se publica: el error aparece junto al grupo y el foco va a «Hombre».
- En la tienda se ve como «Caballero», «Dama» o «Unisex» en la tarjeta y en «Ver detalles», y el
  filtro «Público» ofrece Todos, Caballero, Dama y Unisex (cada opción filtra por su valor exacto).
  Es independiente de la tabla de la guía de tallas.
- Los productos **anteriores** sin clasificar siguen visibles en «Todos», sin etiqueta. Al editarlos,
  el editor avisa «todavía no tiene público» y pide elegirlo para guardarlos o publicarlos (el
  servidor también lo exige: `fn_admin_guardar_producto` y la acción «publicar» de
  `fn_admin_estado_producto`). Ocultarlos, retirarlos o restaurarlos no lo exige.
- Lo aplica la migración `20261109010000_publico_unisex.sql`. Un servidor sin ella rechaza Unisex:
  el panel conserva el formulario y dice que falta aplicar esa migración.

## Historial de cambios (17)

El botón **«Historial»** abre los cambios de **zapatillas, colores y tallas** que registra
`public.historial` (por disparador, en cada alta, cambio o baja), del más reciente al más antiguo.

- Filtros **Todos, Zapatillas, Colores y Tallas**. Cambiar de filtro empieza la lista desde el
  principio; «Ver cambios anteriores» pide la página siguiente (25 por página, por `id`
  descendente, sin repetir).
- Cada cambio muestra: tipo, **fecha y hora de Colombia**, **quién** («Tú», el nombre de otra cuenta
  administradora o «Sistema o mantenimiento» si no hubo sesión), **qué** zapatilla, color o talla y,
  cuando corresponde, el valor **anterior → nuevo** (precio, código, público, categoría, visibilidad,
  estado y vigencia de una talla…). Si el registro ya no está en el tablero, se describe con los
  datos guardados en el propio evento.
- Los cambios de una misma operación (mismo `lote`, por ejemplo un guardado del editor) se marcan
  como «misma operación» y quedan unidos visualmente.
- Solo lectura y solo para administradores (RLS); el acceso se comprueba antes de cada página. Las
  respuestas que llegan tarde —de un filtro anterior, de un historial ya cerrado o de una sesión
  cerrada— se descartan sin pintarse.

## Exportar el catálogo a CSV (17)

**«Exportar catálogo»** descarga `gama-talla-catalogo-AAAA-MM-DD.csv` (fecha de Colombia) con el
inventario **completo**, también lo oculto y lo retirado:

- Una fila por **color y talla**; un modelo sin colores o un color sin tallas tienen su fila con
  esas columnas vacías.
- Columnas: códigos actuales (zapatilla y color), modelo, marca, categoría, público («Hombre»,
  «Dama», «Unisex» o «Sin clasificar»), referencias del proveedor, estado en la tienda (Publicada,
  Oculta o Retirada), color visible, precio y precio anterior en COP (números enteros), talla, talla
  activa, disponibilidad guardada y en la tienda, procedencia y vigencia (desde, vence y horas, en
  hora de Colombia).
- UTF-8 con BOM y separador **punto y coma**, como lo espera Excel en español. Se escapan comillas,
  saltos de línea y punto y coma, y un texto que empiece por `=`, `+`, `-`, `@`, tabulador o retorno
  se antepone con `'` para que la hoja de cálculo no lo ejecute como fórmula.
- Antes de exportar se comprueba el permiso. Usa las mismas lecturas paginadas del tablero: si una
  página falla, se avisa y **no se descarga nada** (nunca un archivo incompleto).
- Limitación conocida: Excel puede interpretar por su cuenta tallas como `41 1/3` o `40,5` como
  números o fracciones al abrir el archivo; el texto del CSV es el exacto.

## Respaldo y recuperación (17)

Comandos en `scripts/respaldo/`. El paquete se guarda **fuera del repositorio** y nunca contiene
claves, sesiones, cuentas de Auth, `public.administradores` ni datos de envío de clientes (esos solo
existen en el navegador de cada cliente). Los autores del historial quedan como UUID.

```bash
# 1. Respaldar (el stack local de este proyecto; o el proyecto enlazado, solo lectura)
node scripts/respaldo/respaldar.mjs --origen local  --salida "C:\Users\kevin\Documents\Revisiones_Gama_Talla\respaldos"
node scripts/respaldo/respaldar.mjs --origen remoto --confirmar-remoto --salida "C:\Users\kevin\Documents\Revisiones_Gama_Talla\respaldos"

# 2. Verificar (no escribe nada; código 0 = válido)
node scripts/respaldo/verificar.mjs "<carpeta del paquete>"

# 3. Preparar y arrancar OTRO stack local, vacío y desechable (otros puertos: API 127.0.0.1:56321)
node scripts/respaldo/preparar-destino.mjs --carpeta "C:\Users\kevin\Documents\Revisiones_Gama_Talla\destino_restauracion" --id gt_restauracion
npx --yes supabase@3.0.0 start --workdir "C:\Users\kevin\Documents\Revisiones_Gama_Talla\destino_restauracion" -x realtime,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor

# 4. Restaurar en él
node scripts/respaldo/restaurar.mjs "<carpeta del paquete>" --destino-workdir "C:\Users\kevin\Documents\Revisiones_Gama_Talla\destino_restauracion" --informe informe.json

# Desechar el destino
npx --yes supabase@3.0.0 stop --no-backup --workdir "C:\Users\kevin\Documents\Revisiones_Gama_Talla\destino_restauracion"
```

Etapa 18: el paquete guarda cada fila completa, así que `variantes.forma_muestra` (círculo o foto)
viaja y se restaura tal cual, junto con las fotos y las claves públicas. El destino debe tener las
**16 migraciones** del repositorio (incluida `20261117010000`). Un paquete **anterior** a la etapa 18
(sin esa columna) también se restaura: todos sus colores quedan en «círculo», y la verificación lo
comprueba aparte y lo dice al final. El CSV de «Exportar catálogo» es un inventario para leer, no
para restaurar: no incluye la presentación del color (ni el tono del círculo ni círculo/foto).

**Qué guarda el paquete** (`gama-talla-respaldo-<fecha>-<origen>/`):

| Archivo | Contenido |
|---|---|
| `manifiesto.json` | Versión del formato (1), fecha, origen, commit (y si había cambios sin commit), migraciones, recuentos, secuencias y **SHA-256 y tamaño** de cada archivo |
| `datos/catalogo.json` | `productos`, `variantes`, `tallas`, `fotos`, `historial` y `configuracion`, leídos en **una sola sentencia** (una instantánea coherente), más migraciones y secuencias |
| `fotos/productos/…webp` | Cada archivo de `fotos-catalogo` referenciado por `fotos`, descargado con la API de Storage, en su misma ruta de objeto |

Las fotos que son archivos del repositorio (`assets/…`) no se copian: se registran con su ruta, el
commit que las contiene y su SHA-256 (se exige que estén versionadas y sin cambios). El paquete se
escribe como `….incompleto`, se verifica y solo entonces se renombra.

**Restaurar** se niega si el paquete no pasa la verificación, si el destino no es local, si es el
mismo proyecto de origen, si ya tiene catálogo, historial u objetos en `fotos-catalogo`, o si su
esquema no es el de esta entrega (todas las migraciones del repositorio, incluida la de Unisex).
Después:

1. **Storage:** sube cada foto con la API de Storage del destino (misma ruta, sin sobrescribir) y
   comprueba los bytes servidos.
2. **Base, en una transacción:** suspende los disparadores de usuario de `productos`, `variantes`,
   `tallas` y `fotos` **solo dentro de ella** —si no, al insertar recalcularían `clave_catalogo` (el
   UUID en lugar de la clave original, por ejemplo un código GT anterior a un renombrado), los
   códigos, `actualizado_en` y las vigencias, y duplicarían el historial—, inserta las filas tal
   cual (UUID, códigos, claves, relaciones, estados, vigencias, fechas e historial con sus `id`),
   la configuración y las secuencias, y los reactiva. Si algo falla, se deshace todo. De las rutas
   de las fotos de Storage solo cambia el origen (al Storage local del destino).
3. **Verificación:** filas idénticas al paquete, `clave_catalogo` byte a byte, disparadores
   activos, secuencias, ids de `catalogo_publico`, bytes de cada foto servida, generación de
   **códigos nuevos** (en una transacción que se deshace) y auditoría de funciones con **0 filas**.
   `catalogo_publico` se lee **por páginas ordenadas por `id`** (`scripts/respaldo/vista.mjs`): la API
   local limita cada respuesta a 1.000 filas, así que una sola petición dejaría fuera lo que pase de
   ahí. Cada página valida su estado HTTP y su contenido (JSON, arreglo, `id` de texto, `variantes`,
   sin ids repetidos entre páginas); un 503 con cuerpo de texto, un 200 que no es JSON o un servidor
   caído son un fallo de verificación con la página y lo recibido, nunca una lectura parcial.

Si una comprobación falla **después de confirmar la base**, el informe (`--informe`) queda en
`verificacion-fallida` y el mensaje dice qué quedó restaurado y que **no se deshizo**: las filas de
la base (zapatillas, colores, tallas, fotos, historial, ajustes, con los disparadores reactivados) y
las fotos subidas a Storage; el informe lo guarda en `restaurado`. Los resultados posibles del informe
son `paquete-no-valido`, `rechazado`, `parcial-storage`, `parcial-base`, `verificacion-fallida` y `ok`.

Si una fase falla, el mensaje dice qué quedó parcial (por ejemplo, «las 2 fotos ya están en el
Storage del destino; la base sigue vacía») y cómo repetir en un destino limpio:
`npx --yes supabase@3.0.0 db reset --workdir "<destino>"` (borra el destino) o `stop --no-backup` y
`start`.

El ciclo completo con datos ficticios (respaldo, paquetes alterados, fallo simulado, restauración y
comparación origen ↔ destino, incluida una línea de carrito V3 en la tienda real) se reproduce con:

```bash
node supabase/pruebas/reproducir/ciclo_respaldo_17.mjs --destino-workdir "<destino vacío>" --salida "<carpeta fuera del repo>"
```

## Administrar el catálogo (16)

- **«Agregar zapatilla»** está siempre arriba del tablero (y en el aviso del catálogo vacío).
  **«Editar»** abre cada zapatilla. El editor ocupa toda la pantalla en el celular y es un panel
  centrado en el escritorio; Escape o «Cancelar» piden confirmación si hay cambios sin guardar, y el
  navegador avisa antes de abandonar la página. Cerrar el selector de fotos sin elegir ninguna no es
  salir (etapa 19): su evento «cancel» burbujea hasta el diálogo y se ignora; el editor conserva
  campos, fotos, posición y foco.
- **Modelo:** nombre, marca, categoría, referencia del proveedor (puede repetirse: no es el
  identificador), tabla de la guía de tallas (hombre o mujer), orden, descripción, «Destacada» y
  «Nuevo ingreso».
- **Colores:** nombre, referencia del color, precio actual y anterior y «Color visible en la
  tienda». Precio `0` = «Precio por confirmar»; el precio anterior debe ser mayor que el actual (y no
  se admite con precio 0). Un color se desactiva, no se borra.
- **Tallas:** se añaden una a una o separadas por punto y coma (`38; 39; 40`), con la gramática de
  la base (`40`, `40,5`, `40.5`, `40 1/3`). Se rechazan los equivalentes en el mismo color (`40.5`
  si ya existe `40,5`): se reactiva la existente. Las etiquetas existentes no se renombran ni se
  normalizan. Una talla nueva queda **por revisar**; las existentes solo se desactivan o reactivan.
- **Cambios hechos en otro lugar mientras editas.** El formulario envía, por cada talla, cómo
  estaba al abrirlo. El servidor solo aplica lo que cambiaste tú: si una talla que no tocaste se
  reactivó o desactivó entretanto (por ejemplo, «Confirmó el proveedor» desde otra pestaña), ese
  cambio se conserva y el aviso de guardado lo dice. La comprobación y la escritura van juntas en el
  servidor, con la fila bloqueada; el estado, la confirmación y la vigencia de la talla no se tocan.
- **Guardar nunca confirma disponibilidad ni renueva vigencias.** Para confirmar, las acciones de
  15B del tablero («Confirmó el proveedor», «Nueva publicación»).
- **Guardar oculta / Guardar y publicar.** Una zapatilla nueva se guarda oculta. Publicar es una
  acción aparte que exige **un mismo color visible** con al menos una foto y una talla activa (una
  foto en un color y una talla en otro no bastan, y un color oculto no cuenta); si falta algo, queda
  guardada y oculta y se dice qué falta. «Ocultar de la tienda», «Retirar del catálogo» (oculta y
  conserva todo; aparece en el filtro «Retiradas») y «Restaurar» (vuelve oculta).
- Se conservan UUID, código interno (`GT-…`), códigos de color (`GT-…-A`) y las claves del carrito:
  cambiar nombres, referencias o fotos no regenera nada.

### Fotografías

| Límite | Valor | Por qué |
|---|---|---|
| Archivo original | JPEG, PNG o WebP, hasta 15 MB | Se comprueba la **firma del contenido**, no la extensión, y que el navegador pueda decodificarla |
| Dimensiones | Lado mayor de 400 px como mínimo; hasta 50 megapíxeles | No se amplían fotos pequeñas (aviso por debajo de 900 px) |
| Foto publicada | WebP, lado mayor hasta 1600 px, proporciones intactas, sin recortes | Objetivo orientativo 150–250 KB; nunca más de 600 KB |
| Por color / por vez | 12 / 12 | |
| Bucket `fotos-catalogo` | Solo `image/webp`, 1 MiB por archivo | Lo impone Storage, además del panel |

- Un WebP que ya es adecuado (hasta 1600 px y 300 KB) se sube **tal cual**. Lo demás se redimensiona
  sin ampliar y se codifica a WebP probando calidades de 0,86 a 0,68 hasta llegar al objetivo; si
  recomprimir no mejora un WebP, se conserva el original. La salida se comprueba: si el navegador
  no genera WebP de verdad, se dice y no se sube otra cosa.
- Cada foto muestra vista previa, dimensiones, peso original → final y el progreso de subida.
- Nombres únicos y versionados: `productos/<producto>/<color>/<milisegundos>-<10 aleatorios>.webp`.
  Nada se sobrescribe (no hay política UPDATE). Reemplazar sube un archivo nuevo.
- **Quitar de la galería** quita la fila de `fotos`, no el archivo. **Archivos sin usar** (en el
  editor) lista lo que está en Storage y en ninguna galería guardada; «Borrar definitivamente» pide
  confirmación, vuelve a comprobar que nadie lo usa y borra con la API de Storage (nunca por SQL).
  Storage también lo impide en el servidor si alguna galería lo referencia.
- **Costo de almacenamiento y transferencia (estimación, sin miniaturas):** con ~2.000 fotos de
  ~200 KB, unos **400 MB**. Una visita típica (12 tarjetas y 2 fichas de 4 fotos) transfiere unos
  4 MB, es decir ~4 GB al mes por cada 1.000 visitas; los archivos llevan caché de un año y sus
  nombres no cambian, así que las visitas repetidas descargan mucho menos. Compara estas cifras con
  los límites vigentes de tu plan de Supabase.
- **Miniaturas: no se generan.** Duplicarían el trabajo de cada foto. Si se añadieran (unos 400 px y
  ~30 KB cada una), costarían ~60 MB más para 2.000 fotos y reducirían el peso de las tarjetas del
  catálogo de ~2,4 MB a ~0,4 MB por visita. Queda como mejora opcional.

### Fallos entre Storage y la base de datos

- Las fotos se suben **antes** de guardar; el guardado solo acepta archivos que ya están en Storage
  (la función lo comprueba). Una subida fallida nunca deja una referencia publicada.
- Si se pierde la respuesta de una subida, el panel mira en Storage si el archivo llegó; si no
  aparece, ofrece reintentar **con el mismo nombre** (no se duplica). No afirma que falló.
- Un guardado es **una** llamada a `fn_admin_guardar_producto`, en una transacción: o se aplica todo
  (producto, colores, tallas, galería) o nada.
- Cada guardado lleva un identificador de operación. Si se pierde la respuesta, el panel relee la
  zapatilla (solo lectura): si su `ultima_operacion` es la de ese guardado, se aplicó (nadie más
  conoce ese valor). Si no, dice «Resultado no confirmado» con lo que sabe (sigue sin cambios y
  podría aplicarse, o cambió por otra edición) y permite **reintentar con la misma operación**: el
  servidor no la aplica dos veces. Una creación nunca se repite con identificadores nuevos.
- Formularios desactualizados: el servidor compara la `version` y la actualiza en la misma
  transacción. Si otra edición se guardó antes, no se sobrescribe nada; el formulario conserva tus
  datos y ofrece cargar la versión actual.
- Los archivos antiguos no se borran al reemplazar una foto, y no se ofrece borrar archivos mientras
  haya una operación sin confirmar.
- Si la sesión vence con cambios sin guardar, el formulario se conserva en memoria y, al volver a
  entrar, el tablero ofrece «Volver al formulario».

## Gestionar la disponibilidad (15B)

1. Busca la zapatilla (código interno, referencia, marca o modelo) y, si quieres, filtra por
   «Con tallas disponibles», «por revisar», «agotadas» o «Con elementos ocultos». Un producto aparece
   en todos los filtros que le correspondan: puede tener tallas en varios estados a la vez.
2. Pulsa las tallas que quieras, **de uno o varios modelos y colores** (etapa 18): cada pulsación
   selecciona o quita esa talla y conserva las demás, sin teclas modificadoras. La selección se guarda
   por el UUID real de cada talla (la 40 de un color no es la 40 de otro). Abajo aparece la barra de
   acciones con el total («4 tallas seleccionadas · 2 modelos · 3 colores»). **«Seleccionar tallas
   visibles»** (encima de la lista) añade todas las que se ven; **«Quitar selección»** la vacía. Buscar
   o filtrar **conserva** la selección y dice cuántas tallas quedan fuera de la vista. Al perder el
   acceso se limpia.
   - **«Seleccionar tallas» en cada modelo** (etapa 19): un menú con *Todas las tallas*, *Tallas
     activas*, *Tallas desactivadas*, *Tallas agotadas* y *Tallas por revisar*, cada una con su
     cantidad («Ninguna» si no hay; elegirla lo dice y no cambia nada). Cada opción **define** la
     selección dentro de ese modelo y conserva la de los demás; después se puede seguir marcando y
     desmarcando talla a talla. Activa/desactivada es el indicador `activa`; agotada y por revisar son
     el mismo estado que muestra el panel (el que calcula Supabase, con la vigencia vencida incluida;
     para lo que la tienda no muestra se aplica la misma regla que `fn_estado_publico` a lo guardado).
     Funciona con ratón, teclado (flechas, Inicio, Fin, Intro, Escape, que devuelve el foco al botón)
     y pantalla táctil; un clic fuera lo cierra.
   - **Barra compacta** (etapa 19): total, «Ver selección», «Cambiar estado» y «Quitar selección». En
     celular las seis acciones aparecen al pulsar «Cambiar estado»; en escritorio están siempre a la
     vista. **«Ver selección»** lista lo elegido por modelo, color y código; cada talla muestra su estado
     y, al desplegarla, el estado guardado, la vigencia y la procedencia; «Ir al color» lleva a ella.
     Seleccionar ya no añade bloques entre las tarjetas: la lista no cambia de altura al pulsar. Los dos
     plegables viven dentro de la barra (nunca una ventana encima de otra) y Escape los cierra. El
     tablero deja libre abajo el alto **medido** de la barra (y del aviso de resultado), así la última
     talla siempre se alcanza; respeta el área segura inferior.
   - **Foto de cada color** (etapa 19): cada fila de color muestra la primera foto de SU galería (en su
     orden), en una miniatura de tamaño fijo con la foto completa (`object-fit: contain`) y carga
     diferida; «Sin foto» si no tiene. Al cambiar la foto principal se ve tras «Actualizar» o al volver
     del editor. En celular los colores y sus tallas usan todo el ancho de la tarjeta.
   - **Cada modelo, una tarjeta** (etapa 19): borde exterior `--linea-fuerte` con el radio de las
     superficies y una sombra mínima, que contiene cabecera, botones, colores y tallas; más espacio
     entre modelos. Los separadores entre colores (`--linea`) son más suaves que ese borde.
   - **Búsqueda y pulsaciones** (etapa 19): la búsqueda se aplica 120 ms después de escribir. Si en ese
     momento hay una talla pulsada (puntero abajo, o Espacio, que actúa al soltar), el repintado espera a
     que termine la pulsación: antes, la talla se sustituía a mitad del clic y el navegador lo
     descartaba. Tras repintar, el foco vuelve a la misma talla (o botón) si lo tenía.
3. Elige la acción. Un diálogo detalla qué se modificará, **agrupado por modelo y color**, con sus
   códigos y tallas, explica el efecto y pide confirmación:

| Acción | Qué hace | Cuándo usarla |
|---|---|---|
| **Confirmó el proveedor** | `fn_confirmar_por_proveedor`: el servidor pone la fecha de confirmación; la vigencia empieza ahí y dura las horas indicadas (por omisión, la de la tienda: 48 h; máximo 60). La publicación original se conserva | El proveedor te confirmó directamente que hay |
| **Nueva publicación** | `fn_confirmar_por_publicacion`: pide la **fecha y hora originales** de la publicación, en hora de Colombia (UTC−5, sin horario de verano); no se rellena con «ahora». La vigencia empieza en esa fecha. Si ya pasó, la talla queda por revisar | El proveedor volvió a publicar el modelo |
| **Marcar agotada** | `fn_marcar_agotada`, con nota interna opcional. No borra nada | El proveedor confirmó que no hay |
| **Dejar por revisar** | Pone el estado en `REVISAR` (una sola escritura, permitida por el RLS de administrador). No inventa fechas ni confirma nada | No sabes si hay; distinto de «agotada» |
| **Desactivar tallas** | `activa = false` en una sola escritura (todas o ninguna). Deja de ofrecerse; conserva registro, estado, fechas e historial. Informa de las que ya estaban desactivadas | Ya no la vendes, pero quieres conservarla |
| **Activar tallas** | `activa = true` en una sola escritura. Conserva estado y fechas: la tienda calcula la disponibilidad con la vigencia actual. No confirma nada. Informa de las que ya estaban activadas | Vuelves a ofrecerla |

- **Varias tallas, varios colores:** antes de escribir se relee en una sola consulta el estado de
  todas las variantes implicadas; si alguna talla cambió en otro lugar, no se aplica nada. Las
  confirmaciones y «agotada» se guardan talla por talla: un fallo parcial dice cuáles se aplicaron,
  identificadas por modelo, color, código y talla, y deja seleccionadas solo las que no se aplicaron
  (reintentar no repite las aplicadas). Con una respuesta perdida se consulta el estado actual y no
  queda nada preparado para repetir. Mientras se procesa, todo queda bloqueado.

- **Volver al lugar de trabajo** (etapa 19): al abrir una acción se guarda la última talla con la que
  trabajaste (modelo, color y talla, por UUID) y dónde estaba en la pantalla. Tras guardar y releer, la
  misma talla vuelve a quedar a la misma altura y recibe el foco, sin subir al inicio (mientras se
  relee, la lista conserva su alto). Búsqueda y filtro se conservan. Si el cambio la saca del filtro
  activo, queda el modelo más cercano en su lugar y el resultado lo explica («… ya no aparece con el
  filtro …; te dejamos junto a …»). El resultado se muestra **fijo abajo**, encima de la barra, como
  región de estado anunciada; si todo salió bien el detalle por talla queda plegado. Cancelar el
  diálogo no mueve la página y devuelve el foco al botón de la acción (en celular, a «Cambiar estado»).
  Lo mismo tras un fallo parcial o un cambio concurrente.
- Las confirmaciones **reactivan** una talla desactivada (`activa = true`); el diálogo lo avisa antes.
  Ninguna acción publica un producto o un color ocultos.
- El estado que ve el cliente lo sigue calculando Supabase; el panel no usa el reloj del navegador
  para él. Solo el menú «Seleccionar tallas» lo usa para agrupar las tallas que la tienda no muestra
  (ocultas o desactivadas), con la misma regla que `fn_estado_publico`.
- **Historial:** desde la etapa 17 cubre zapatillas, colores y tallas, con filtros (ver «Historial
  de cambios» arriba). Es solo lectura.

### Cómo se protege cada operación

- Antes de escribir se comprueban la sesión, el permiso (`fn_es_administrador()`) y que la selección
  siga vigente: si alguna talla cambió desde que se cargó (`actualizado_en`), no se aplica nada.
  Esta consulta previa **detecta los cambios hechos antes de ella, pero no es un bloqueo atómico**:
  entre la consulta y la escritura, otra pestaña u otra cuenta todavía puede cambiar la misma talla,
  y la escritura se aplicará igualmente.
- Mientras se aplica, todo lo demás queda bloqueado: no hay envíos dobles ni acciones cruzadas.
- Las tres funciones trabajan **talla a talla**: con varias tallas son varias solicitudes, no una
  operación única, y el resultado dice cuáles se aplicaron y cuáles no. «Dejar por revisar» es una
  sola escritura para toda la selección.
- Sin reintentos automáticos. Solo una **respuesta válida de la escritura** confirma qué hizo esa
  petición. Si la respuesta se pierde (o no confirma el cambio), la talla queda como **«Resultado no
  confirmado»**:
  - El panel no repite la petición ni escribe nada para comprobarla, y no renueva vigencias.
  - Relee la talla con `fn_admin_tallas()` (solo lectura) y muestra su **estado actual**: estado
    guardado, procedencia, publicación original, vigencia y si está desactivada. Ese estado **no se
    atribuye a la petición**: una fecha de actualización distinta puede venir de otra acción, otra
    cuenta u otros parámetros, y una talla sin cambios tampoco prueba que la petición fallara, porque
    puede seguir en camino y aplicarse después. El aviso lo dice así («cambió…, pero no sabemos por
    qué operación» o «sin cambios por ahora; la petición todavía podría aplicarse»). Nunca anuncia,
    por ejemplo, que una talla quedó por revisar si la relectura la muestra en otro estado.
  - Si la relectura funciona, los datos se recargan y la selección se vacía: cualquier acción
    posterior exige elegir las tallas y confirmar de nuevo.
  - Si tampoco puede leerla, vacía la lista y bloquea las acciones hasta que «Actualizar» traiga el
    estado real.
  - En un lote, las tallas con respuesta válida conservan su resultado («confirmada…», «no se
    aplicó» con el motivo) y las que quedaron después de la pérdida aparecen como «no se intentó».
- Después de cada acción los datos se recargan desde el servidor, conservando búsqueda, filtro y
  posición. Las lecturas se piden por páginas ordenadas, sin truncarse en el límite de la API.
- Las columnas internas de las tallas se leen con `fn_admin_tallas()`; las escrituras solo devuelven
  columnas públicas.

## Abrirlo en local

En la raíz del proyecto, en PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\abrir-panel.ps1
```

El guion arranca el servidor estático en `127.0.0.1:8765` si no está en marcha y abre
**http://127.0.0.1:8765/admin/**. A mano es lo mismo:

```bash
python -m http.server 8765 --bind 127.0.0.1
# y abrir http://127.0.0.1:8765/admin/
```

El panel habla directamente con el proyecto de Supabase configurado: con `admin/config.js` apuntando
a `gama-talla-dev`, lo que se ve son los datos reales. **Guardar en el panel escribe en ese proyecto.**
Las fotos (etapa 16) necesitan que las migraciones `20261108010000` y `20261108020000` estén aplicadas
en él (bucket y funciones).

## Configuración

`admin/config.js` **no se versiona** (está en `.gitignore`). Se crea copiando `config.ejemplo.js`:

| Valor | Dónde se obtiene |
|---|---|
| `supabaseUrl` | Dashboard → Project Settings → Data API → Project URL |
| `clavePublicable` | Dashboard → Project Settings → API Keys → Publishable key (`sb_publishable_…`) |

Solo la clave **publicable**. El panel rechaza una clave secreta (`sb_secret_…`) o un JWT y muestra
«Falta configurar el panel». La protección real la hacen el RLS y las funciones de Supabase.

## Cómo protege el acceso

- **Sesión:** la gestiona el SDK oficial (`vendor/supabase-js-2.118.0`, versión fijada y servida desde
  el propio sitio; ver su `LEEME.txt`). Se guarda solo bajo la clave `gama-talla-panel-sesion` de
  `localStorage`: el carrito y la caché de la tienda no se tocan, y la tienda sigue consultando como
  visitante con su clave publicable, sin la sesión del panel.
- **Permiso:** antes de mostrar o recargar datos se verifica la sesión con Auth en el servidor
  (`getUser`) y el permiso con `fn_es_administrador()`. Se repite en cada «Actualizar» y al volver a la
  pestaña (como mucho cada 30 s). Si el permiso se retira o la sesión vence, los datos desaparecen.
- **Errores de red:** no se muestran datos anteriores; el SDK reintenta las lecturas hasta 3 veces y
  después aparece un aviso con «Reintentar».
- **Cerrar sesión:** cierra la sesión de este dispositivo con el SDK (`signOut({ scope: "local" })`),
  lo que revoca su token de refresco, y borra solo la clave del panel.
- **Página:** política de seguridad de contenido estricta (solo scripts propios; conexiones solo a
  Supabase), `noindex` y sin `Referer`. Todo el contenido se pinta con `textContent`.

## Qué lee

| Dato | De dónde |
|---|---|
| Productos, colores, precios y fotos (también ocultos) | Tablas `productos`, `variantes` y `fotos` (RLS de administrador) |
| Tallas y sus columnas internas | `fn_admin_tallas()` |
| Estado de cada talla en la tienda | `catalogo_publico`: lo calcula Supabase, no el reloj del navegador |

Lo que no está publicado (producto, color o talla inactivos) se presenta como «no visible en la tienda».

## Pruebas (solo local)

Con el stack local de Supabase y la tienda servida:

```bash
# Storage activo (la etapa 16 lo necesita): no se excluye storage-api
npx --yes supabase@3.0.0 start -x realtime,imgproxy,mailpit,postgres-meta,studio,edge-runtime,logflare,vector,supavisor
python -m http.server 8765 --bind 127.0.0.1      # en otra terminal
npx playwright test tests/etapa15 tests/etapa16 tests/etapa17 --workers=1
node supabase/pruebas/80_catalogo_http_local.mjs  # PostgREST y Storage por HTTP real
npx --yes supabase@3.0.0 stop --no-backup
```

Etapa 17: `tests/etapa17/panel.spec.js` (Unisex, público obligatorio, heredados, servidor sin la
migración, historial, CSV y acceso; marca «MARCA DIECISIETE») y `tests/etapa17/tienda.spec.js`
(tarjeta, Unisex y filtros con Supabase simulado). La migración se prueba desde las 14 anteriores
con `supabase/pruebas/reproducir/datos_previos_17.sql` y `verificar_migracion_17.sql` (ver su
README), y sus reglas con `supabase/pruebas/92_publico_obligatorio.sql`.

Etapa 19: `tests/etapa19/lector.spec.js` (lector sin servidor: mensaje Reebok y variantes, público
combinado, «todas las tallas», números de modelo y ejemplos anteriores) y `tests/etapa19/reparto.spec.js`
(importador con el Supabase local: lectura en las fichas, regla según el público, reparto entre fichas
y colores saltando una foto manual, agrupar durante la revisión, reordenar, destino a mano, sobrantes,
faltantes, archivo inválido y reemplazo, doble clic, guardar y recargar, celular). Ajustes:
`lector.spec.js` también cubre los mensajes Nike 7 CAMARAS, «numeración» con variantes y tallas
explícitas, y varios precios; `tests/etapa19/versiones.spec.js` (orden de la ventana y estado del bloque
de ajustes, elección y conservación del precio, versiones Dama/Hombre independientes, agrupar del mismo
público, separar y volver a agrupar durante el reparto, ajustes en bloque, guardar y coincidencias con el
catálogo por público). Marca ON y destinos: `lector.spec.js` (mensaje ON y variantes, ON solo como
palabra completa al principio, marcas compuestas y marcas del catálogo) y `tests/etapa19/destinos.spec.js`
(ON y una marca ficticia del catálogo en el importador; ajustes solo a las fichas 1 y 3, la 2 intacta al
releer y al cambiar su proveedor, aplicación repetida, precios a mano, selección al repintar,
independencia del guardado y del reparto, avisos al añadir, agrupar, separar y guardar, guardar y recargar).
Tablero: `tests/etapa19/tablero.spec.js` (marca ficticia «MARCA TABLERO T19», nueve modelos): las seis
acciones desde un modelo de abajo en escritorio y en celular (misma altura, foco, sin saltar arriba,
resultado a la vista), selección entre modelos, cancelar, fallo parcial, salir del filtro activo, el
menú por modelo con ratón, teclado y pantalla táctil, la foto de cada color (orden de la galería, «Sin
foto», cambio de la principal), la barra en 360 × 560, 390 × 844 y escritorio, la separación entre
modelos a 360, 390 y 1440 px, y una pulsación con la búsqueda por repintar (ratón y Espacio; sin la
corrección el clic se pierde en los tres navegadores). Capturas en la carpeta temporal
(`gama-talla-19-tablero`). `tests/etapa19/editor-cancelar.spec.js`: cerrar el selector de archivos del
editor sin elegir conserva el editor; Escape sigue avisando de los cambios sin guardar.

Etapa 20: se ejecutan contra el **entorno aislado** (`node scripts/entorno-local.mjs`, puerto 8770, con
la configuración del Supabase LOCAL; nunca con los `config.js` reales del 8765):

```bash
node scripts/entorno-local.mjs        # en otra terminal (puerto 8770)
SITIO=http://127.0.0.1:8770 npx playwright test tests/etapa20 --workers=1
```

`tests/etapa20/separador.spec.js` y `perfiles-lector.spec.js` no necesitan servidor (separación con
saltos internos, emojis, encabezados y multimedia; los mensajes Reebok, Nike 7 CAMARAS, ON y New Balance
nunca se dividen; 30 publicaciones; Perfil general idéntico al lector anterior; dos proveedores;
prioridad de las tallas explícitas; alias y protecciones de ON, Slip On, Air Max 90 y Club C 85;
reglas literales y validación). `pegado.spec.js` (pegado en el importador: crear en la ficha inicial
vacía, doble clic, encabezados, dudosas, unir y separar, lote con trabajo previo y celular),
`perfiles.spec.js` (crear, validar, editar y eliminar perfiles sin alterar lo leído; volver a leer con
correcciones a mano; recuperación del borrador con el perfil eliminado; «Recordar para este proveedor») y
`borradores.spec.js` (recuperación tras recargar con fotos, orden, principal, agrupaciones y ajustes; foto
a medio optimizar; falta de espacio simulada; cerrar sesión y otro usuario o proyecto; dos pestañas;
respaldo con fotos, mismo identificador, otro usuario y archivos no válidos; guardado parcial con
respuesta perdida; recarga en mitad del guardado; reintento rechazado por un alta que sí llegó; lote de
30 publicaciones y 20 imágenes; guardado local fallido al cambiar de lote; traspaso sin confirmar;
trabajo sin mensaje ni modelo). `colores.spec.js` («(N colores)» en el lector, el pegado masivo y la
ficha; cantidades no válidas; relectura y doble clic; cambiar la cantidad sin perder fotos; reparto,
borrador, respaldo y guardado) y `categorias.spec.js` (selector en el editor, la ficha, los ajustes y el
perfil; categoría antigua y personalizada; «Sin cambiar»; prioridad de lo elegido a mano; teclado y
celular; el menú sigue abierto aunque la ficha se repinte mientras se elige). Las pruebas antiguas que escribían la categoría usan `elegirCategoria`/`campoCategoria`
(`tests/etapa15/ayudas-panel.js`). Modelos ficticios « P20», borrados al terminar; fotos ficticias en
`gama-talla-20-fotos` y capturas en `gama-talla-20-capturas` (carpeta temporal).

Etapa 18: `tests/etapa18/importador.spec.js` (los dos mensajes de ejemplo, lote con agrupación de
colores y precio de venta, coincidencia con el catálogo, fallo parcial con reintento, selector con un
círculo y dos miniaturas en celular y escritorio, ficha antigua y build). Usa fotos ficticias y la
marca «NEW BALANCE» solo con modelos de prueba («9060 P18», «LOTE A P18»…, además de 603 y 1080), que
borra al terminar. Requiere la migración `20261117010000`; sus reglas se prueban con
`supabase/pruebas/93_forma_muestra.sql`. `tests/etapa18/ventana.spec.js` cubre la ventana (una sola zona de desplazamiento, extremos con la rueda, 360 × 560, confirmación, cerrar restaura el panel, editor) y «Aplicar todos los ajustes». `tests/etapa18/revision.spec.js` cubre el mensaje Reebok en una línea, el orden del
importador, el foco al añadir, la agrupación, el celular, el tono (recuadro, hexadecimal, validación
al salir, automático) y «Quitar foto» en el importador y el editor (principal, última, subida en
curso, cancelar, limpieza de Storage, recarga y tienda). `tests/etapa18/lector-tallas.spec.js` es la regresión del
lector (una sola talla, modelos, precios y teléfonos que no son tallas, casos «Revisar» y los dos
mensajes del proveedor); no necesita Supabase. El ciclo de respaldo
(`supabase/pruebas/reproducir/ciclo_respaldo_17.mjs`) incluye un color en círculo y otro en foto.

Las pruebas de la etapa 16 generan fotos ficticias con Chromium en la carpeta temporal
(`gama-talla-16-fotos`), usan la marca «Marca Dieciséis» y borran al terminar sus productos y sus
archivos de Storage (también los huérfanos de una ejecución interrumpida). Capturas en
`gama-talla-16-capturas`.

Las pruebas crean usuarios y productos **ficticios** en el stack local con su clave de servicio
local, los borran al terminar y se niegan a correr si la API no está en `127.0.0.1`. Necesitan el
catálogo local vacío al empezar. Si una ejecución anterior se interrumpió antes de limpiar (por
ejemplo, si cae el navegador), retiran primero esos restos —solo los nombres, marcas y correos
`@gamaytalla.test` que ellas mismas crean— y lo anuncian en la salida.

Para ver el panel con muchos productos se pueden cargar en local los 28 **ejemplos** de la tienda
(`supabase/local/semilla-28-productos.sql`). Son datos de demostración: nunca se cargan en el
proyecto remoto. Usan un solo
proceso (`--workers=1`): el servidor de Python no aguanta conexiones en paralelo. Las capturas se
guardan en la carpeta temporal del sistema (`gama-talla-15a-capturas`), fuera del repositorio.

Etapa 21: también contra el **entorno aislado** (8770):

```bash
SITIO=http://127.0.0.1:8770 npx playwright test tests/etapa21 --workers=1
# Con los PDF reales (no están en el repositorio): carpeta donde están, y capturas fuera del repositorio.
GT_PDF_REALES=<carpeta> GT_CAPTURAS_REALES=<carpeta de capturas> SITIO=http://127.0.0.1:8770 npx playwright test tests/etapa21/reales.spec.js --workers=1
```

- **`tests/etapa21/catalogo-pdf.spec.js`** usa catálogos PDF **sintéticos**, generados en
  `ayudas21.js` con la misma estructura y contenido ficticio:
  - **Lector:** tarjetas, portada y despedida fuera, papel por contenido, cruce por foto con orden
    cambiado, foto recodificada (propuesta), ambigua y sin pareja, importes general y por caja, equivalencias del
    título, clasificación por señales, la condición de un precio en el lector común y PDF escaneado o no
    válido.
  - **Importador:** vistas, contadores, infantil, asociaciones, añadir sin duplicar, coste y venta
    separados, ajuste sin doble margen, releer y guardar como oculto. También el borrador con documentos,
    fotos y decisiones tras recargar, el PDF repetido, fechas distintas, celular, y avance y cancelación.
- **`tests/etapa21/correspondencias-respaldo.spec.js`** cubre las correcciones de la revisión:
  - Dos fotos distintas con la misma huella gris dan una propuesta y nunca una «exacta». Al añadirlas al
    lote no entra su coste.
  - La exacta es la elegida en cualquier orden de las candidatas (las seis permutaciones), y en el
    importador, con el documento de precios en los dos órdenes, el coste, el texto preparado y la
    procedencia son los de la tarjeta exacta.
  - Exportar e importar un respaldo con imágenes del PDF en JPEG (forzado sin depender del navegador) y una
    de más de 1 MiB: vuelven las fotos, los destinos, las decisiones y los precios, y se añaden al lote.
  - Una foto final en JPEG sigue rechazándose.
- **`tests/etapa21/reales.spec.js`** solo corre con `GT_PDF_REALES` y no guarda nada. Comprueba 78/78/78
  tarjetas y fotos, los papeles, el cruce 78 a 78, el calzado (57: 41 + 16), los ejemplos de precios, la
  caja, el calzado infantil y la Dama 36–40. Con `GT_CAPTURAS_REALES`, además, captura la revisión en el
  importador.

Etapa 22: también contra el **entorno aislado** (8770):

```bash
SITIO=http://127.0.0.1:8770 npx playwright test tests/etapa22 --workers=1
```

`tests/etapa22/estado-producto.spec.js` (catálogo FICTICIO «MARCA ESTADO T22» en el Supabase local):
- **Publicar y ocultar:** desde la tarjeta, sin abrir el editor. Se comprueba el resultado guardado
  (versión y operación), el catálogo público, que ninguna columna de tallas, colores o fotos cambia, y que
  los demás modelos no cambian.
- **Rechazos y retirados:** la publicación incompleta con su motivo y el modelo que sigue oculto; el
  retirado sin botón.
- **Fallos y concurrencia:** doble clic (una sola operación), conflicto de versión, respuesta perdida
  aplicada, respuesta perdida sin llegar al servidor (Comprobar y Reintentar con la misma operación) y el
  caso en que otra edición dejó el estado igual al deseado.
- **Vista:** posición, búsqueda, filtro y selección, el modelo que desaparece por el filtro, teclado
  (Tab, Intro y Espacio), disposición en escritorio y en celular táctil.

`tests/etapa22/orden-fotos.spec.js` recibe las imágenes en un orden y las elige en otro, y comprueba:
- **Galería y selección:** numeración, quitar y renumerar, «Deshacer última selección», «Reiniciar
  orden», teclado y la secuencia con el destino de cada foto.
- **Confirmación y reparto:** las «sin elegir», la opción rápida «Usar el orden recibido», «Incluir al
  final», «Subir» y «Bajar», «Ordenar por nombre» y el reparto final.
- **Orden recibido:** tras elegir 3 y 1 vuelve a 1, 2, 3; también tras «Ordenar por nombre», «Bajar» y
  recargar el borrador, con destinos manuales, sin reincorporar lo quitado ni lo asignado y con
  borradores anteriores.
- **Persistencia:** recargar con la galería abierta y con el orden confirmado, el destino manual y el
  respaldo con la selección en curso.
- **Identificadores:** nombres de archivo repetidos con la optimización retrasada de forma controlada
  (se elige mientras se optimiza y el orden no se mueve) y los colores que ya tienen fotos, también las
  que se están optimizando, con los avisos de sobrantes y faltantes.
- **Celular táctil:** 390 px, con toques, miniaturas de al menos 120 px y sin desplazamiento horizontal.

No se guarda nada en el catálogo.

Etapa 23: contra el **entorno aislado** (8770), con PDF sintéticos y modelos ficticios « P23»:

```bash
SITIO=http://127.0.0.1:8770 npx playwright test tests/etapa23 --workers=1
```

- **`inventario.spec.js`**: lógica sin red. Reconocer (exacta, proveedor, ambigua, contradictoria, parecida,
  desactivada, retirada, inexistente), costes, tallas, fechas, último conocido, consolidar y memoria exportada.
- **`entregas.spec.js`**: dos entregas de días distintos (documentos y fotos en otro orden; dos colores del mismo
  producto en una sola escritura; un color nuevo; registros sin cambios; repetir la entrega), catálogo anterior
  vinculado a mano con conservación completa, WhatsApp, fechas anteriores y desconocidas, celular y borrador.
- **`guardado.spec.js`**: conflicto antes de enviar y en el servidor, doble clic, respuesta perdida (también con otra
  edición después), petición que no llegó, recarga a mitad, fallo parcial, fotos y fallos del almacenamiento local.
- **`creacion.spec.js`**: alta normal; fallo del borrador antes de subir (cero subidas y cero escrituras) y antes del alta tras
  subir las fotos (el reintento reutiliza fotos, identificadores y operación); almacenamiento no disponible (se prepara y
  exporta, no se crea) y su recuperación; respuesta perdida y recarga sin duplicar; fallo local o de la memoria posterior a una
  creación confirmada; varias fichas con fallo a mitad.
- **`revision.spec.js`**: cambio de proveedor tras confirmar y elegir cambios, operaciones sin confirmar de otro proveedor,
  cambio de público del destino y nombres corregidos; fallo del guardado previo (fotos y actualización) con reintento y
  recarga; tallas que se dejan de anunciar, entregas ya revisadas y mensajes sin tallas.
- **`memoria.spec.js`**: destinos renombrados, desactivados, retirados e inexistentes; parecidas, contradictorias y
  con varios destinos; separación por proveedor, usuario y proyecto; corregir, olvidar, exportar e importar; relación
  pendiente; base en versión 1 y respaldos anteriores.

Etapa 24: contra el **entorno aislado** (8770), con exportaciones y fotos ficticias generadas en la carpeta temporal:

```bash
SITIO=http://127.0.0.1:8770 npx playwright test tests/etapa24 --workers=1
# Con la exportación real (no está en el repositorio): ZIP o carpeta. No añade ni guarda nada.
GT_CHAT_REAL=<ruta> SITIO=http://127.0.0.1:8770 npx playwright test tests/etapa24/reales.spec.js --workers=1
```

- **`lector.spec.js`**: lógica sin sesión. Formatos, Unicode, varias líneas, omisiones, sistema, orden de fechas y zona; nombres de
  archivo; grupos y sus cortes; clasificación; identidad de mensajes; ZIP (ZIP64, rutas, cifrado, tamaños y CRC falsos).
- **`importar.spec.js`**: recuentos, archivos y PDF, periodo y medianoche, propuestas, vistas y colores, mismo texto, públicos,
  precios condicionados, correcciones en bloque, nombres repetidos, TXT con archivos, carpeta, varios TXT, fechas ambiguas, detener
  y continuar, celular.
- **`borrador.spec.js`**: recargar y volver a elegir (también un archivo cambiado), omitida que se completa, guardar y reimportar con
  la etapa 23, otro borrador, guardado local fallido sin subidas ni RPC, memoria fallida, respaldo, datos dañados, base 2 → 3 y
  un ZIP de más de 130 MB.
- **`correcciones.spec.js`**: dos exportaciones sucesivas con fotos distintas (las miniaturas son las de cada una), una miniatura
  de la anterior que termina tarde (se descarta), reconectar la misma exportación (decisiones, fichas y fotos se conservan) y
  actualizaciones de «Novedades y diferencias» con fotos del chat pendientes: bloqueo sin subidas ni RPC, completar y actualizar,
  «Seguir sin esas fotos» y actualizar, y durante el proceso y tras recuperar el borrador.
- **`revision-comoda.spec.js`**: ~200 publicaciones ficticias: el lugar se conserva al seleccionar, incluir y añadir (también
  «Añadir esta publicación» con otras incluidas), sin aviso de cierre; «Seleccionar todo» de la vista (sin pintar), eliminar en
  bloque y una sola, deshacer y recuperar el borrador; «Excluidos» (bolsos y reloj), lo dudoso, la propuesta sin confirmar,
  restaurar y excluir; la barra en el pie a 1366, 390 y 360 px.
- **`plazo.spec.js`**: editor (días validados, guardar oculta, publicar con la hora del servidor, editar sin renovar, nuevo
  plazo con respuesta perdida y conflicto), tablero (vigente, sin vencimiento, vencida, volver a publicar, ocultar y repintar
  al vencer), tienda contra el Supabase local (pestaña abierta, caché antigua, carrito), visitante sin permiso, panel sin la
  migración e importador (ficha, ajustes, borrador y guardado oculto). Las reglas SQL: `supabase/pruebas/94_plazo_publicacion.sql`.
- **`plazo-decimal.spec.js`**: coma y punto (2,5 = 2.5), 60 y 54 horas exactas desde la hora del servidor, límites 1 y 365,
  entradas no válidas y exceso de decimales (nada se envía), guardar oculta, publicar, editar sin renovar, nuevo plazo con la
  respuesta perdida (sin repetir ni extender), guardado con la respuesta perdida confirmado por lectura sin falsos avisos de
  migración, servidor que solo admite enteros (lo dice y no envía fracciones; editor e importador), importador (ficha,
  ajustes sin tocar lo escrito a mano, repetir, borrador y guardado oculto), productos existentes sin cambios y ocultación
  al vencer. Reglas SQL: `supabase/pruebas/95_plazo_decimal.sql`.
- **`editor-concurrencia.spec.js`**: una sola solicitud y una sola operación por acción, con peticiones retenidas y
  liberadas a mano: clic + clic y clic + envío en la misma tarea y doble clic (días enteros), guardado con días decimales y
  la comprobación de capacidad retenida (controles desactivados), nuevo plazo con la comprobación retenida, capacidad
  rechazada o lectura fallida (cero escrituras, controles recuperados, corregir y reintentar), guardar y publicar, publicar
  sin cambios, respuesta perdida con reintento activado dos veces (la operación original, una vez) y respuesta tardía tras
  cerrar el formulario (sesión perdida) y abrir otro (no lo modifica ni libera su reserva).
- **`forma-lote.spec.js`**:
 «Cómo mostrar los colores» en los ajustes: solo las fichas elegidas y todos sus colores (también
  de fichas que no son la activa), tono y fotos conservados, `forma_muestra` guardado; «Sin cambiar» conserva la mezcla, solo la
  presentación, «Elige al menos un ajuste», repetir sin acumular, colores sin foto (círculo y aviso) y la miniatura que
  sigue a la foto principal, borrador, respaldo y respaldo anterior (abre en «Sin cambiar»).

- **`seleccion-anadir.spec.js`**: ~200 publicaciones: «Seleccionar todo» y «Añadir seleccionadas listas», con listas, pendientes
  (propuesta, «por revisar», dependencia fuera de la selección), ya incorporadas, marca ajena en otro día, doble clic,
  posición conservada, continuar tras resolver y la barra en celular (390 y 360 px).
  **WebKit (prueba larga):** con la máquina cargada (≈97 % de CPU) falló una vez al agotar los 20 s de un clic en
  «Mostrar N más». Repetida con menos carga (26–62 %) y alternando la base 272bc756 y esta versión, pasa en ambas
  (2 de 2 cada una), con el mismo patrón: cada «Mostrar más» tarda más que el anterior (≈0,7 → 1,3 → 2 → 3,2 → 4,8 →
  7–8,6 s en la sexta página). **Hipótesis, no verificada:** el coste de pintar cada página crece con lo ya pintado
  (problema compartido con la base, previo a esta entrega) y la carga de la máquina lo multiplica hasta pasar los 20 s.
  No se corrigió aquí (fuera del alcance); conviene medirlo y tratarlo aparte.
- **`agrupacion-modelos.spec.js`**: el lector con los tres textos reales («$100,000», «TALLA EUR 36 AL EUR 44», «DAMA Y
  CABALLERO», dirección del local) y sus contrapruebas (decimales, listas, puntos de miles, coma sin «$», varios precios,
  condición conservada); identidad A/C/distintos y equivalencias; 8 publicaciones del mismo modelo con precios distintos,
  la misma foto repetida, dos fotos del mismo color, parecidos propuestos, otro modelo y otro público aparte, selección
  parcial, condición resuelta en bloque y corrección a mano conservada; equivalencias por proveedor (recordar, otro
  proveedor, corregir, quitar); borrador, respaldo y reimportación sin repetir; inventario reconocido sin alta repetida;
  lote de 40 con una ficha activa (edición conservada, error en otra ficha, la ventana responde mientras se añaden las fotos).
- **`rediseno.spec.js`**: apertura arriba (primera vez, al volver, «Empezar otro lote», continuar y volver desde Borradores),
  lote vacío sin recuento, barra de celular («Seleccionar todo», «Añadir listas (N)» sin recortes y «Más acciones»), vistas y acciones contextuales
  (añadir en la revisión, guardar en el lote; ~55 % de la altura para el trabajo en 360×640), seleccionar sin saltos,
  lo escrito conservado al cambiar de sección y errores que llevan a su color y campo (lote y editor de doce colores, todos a la vista).
- **`capturas-rediseno.spec.js`**: capturas de ambos flujos en 320×568, 360×640, 390×844, 768×1024, 1366×768 y zoom 200 %
  (con `ETIQUETA=antes|despues`), y la proporción del área de trabajo. No comprueba: mide y fotografía.
- **Pruebas anteriores al rediseño y las vistas:** lo que está en una vista oculta no se encuentra por rol ni por
  etiqueta. `seguirLasVistas(page)` (en `etapa20/ayudas20.js`; lo activa `entrarAlPanel`) hace que cada acción, lectura
  o comprobación sobre un elemento del importador pase antes a la vista que lo contiene, como haría quien usa el panel;
  las comprobaciones de ausencia y de foco no cambian de vista. No cambia qué se comprueba. Las pruebas del rediseño lo
  desactivan (`entrarAlPanel(page, admin, { seguirVistas: false })`) porque comprueban a qué vista lleva cada recorrido.
  Se apoya en `_expect` (interno de Playwright 1.64): si una versión nueva lo cambia, las pruebas fallan a la vista.

- **`equivalencias-lectura-fallida.spec.js`**: lectura de las equivalencias fallida al exportar (sin descarga ni aviso de
  éxito) y al importar (sin escrituras ni sustitución), con la caché vacía y con una anterior, fallo entre la revisión y
  «Importar», cambio desde la revisión, recuperación con el conflicto real (se conserva por defecto; se sustituye solo
  eligiéndolo) y compatibilidad (navegador limpio y memoria anterior, también con la lectura fallida).
- **`publicos-equivalencias.spec.js`**: Hombre/Dama, Hombre/Unisex y Dama/Unisex a través de una publicación sin público
  (sin propuesta y sin ejecutar una propuesta pintada antes), una unión válida con el público al principio desconocido,
  una unión antigua contradictoria recuperada de un respaldo, equivalencias contradictorias o con nombres sin público,
  exportar e importar la memoria con equivalencias en un navegador limpio (funcionan para su proveedor y no para otro;
  memoria anterior sin ellas; conflicto conservado o sustituido expresamente; contradictoria no importada) y la
  actualización de la base local desde la versión 3.
- **`rendimiento-lote.spec.js`**: medición (no comprobación) de «Seleccionar todo → Añadir» con 200 publicaciones con foto
  (200 modelos distintos, y 20 modelos × 10): datos, pintado y fotos por marcas `performance.mark` («gama-talla-anadir-*»),
  bloqueo más largo del hilo principal y respuesta de la página. Con `MEDIDAS=<archivo>` las añade a ese archivo.
- **`recuperar-guardado.spec.js`**: «Continuar el borrador» y «Guardar lote como oculto»: un clic (recuperando una o varias
  veces), doble clic, respuesta perdida y fallo local después de crear: un envío por ficha, reintentos con la MISMA
  operación y ninguna otra alta.
- **`limite-fotos.spec.js`**: límite de fotos por color con «Completar en el lote» y al añadir desde la revisión: 11 fotos y tres
  recuperables (solo cabe una; el reintento no duplica), galería llena con archivos pendientes (también tras recargar), espacio
  independiente en dos colores, el espacio comprobado de nuevo al insertar y la reserva de lo que el color ya espera.
- **`tablero-estados-avisos.spec.js`**: barra «Cambiar estado» cerrada y abierta (seis acciones en dos columnas, «Volver»
  conserva la selección, Escape, teclado, sin controles repetidos) en 320, 360, 390 y escritorio; avisos temporales con
  el reloj controlado (5 s tras el resultado final: con el reloj pausado se avanza de 50 en 50 ms hasta que la cuenta
  está armada **y sigue activa** —no cancelada—, y entonces sigue visible a los 4,85 s y se retira pasados los 5,1 s. En
  WebKit el clic que confirma deja el puntero donde aparece el aviso y su paso detiene la cuenta en el mismo instante en
  que se arma: es el comportamiento previsto, así que la prueba aparta el puntero y solo mide una cuenta activa);
  pausa con foco, puntero, «Ver detalle por talla» y pestaña oculta;
  errores, parciales y sin confirmar se quedan; un aviso nuevo no lo cierra el temporizador del anterior; recarga tardía).
  Aviso tras consultar el detalle (recorrido reportado, a 390 px, con ratón, teclado y pantalla táctil EMULADOS por
  Playwright —no son dispositivos físicos—): abrir «Ver detalle por talla» lo mantiene; plegarlo y seguir con otra talla
  vuelve a contar 5 s; foco residual del resumen, aviso que aparece bajo un puntero quieto y `:hover` pegado tras tocar
  no lo retienen; el teclado dentro sí lo protege; «Cerrar aviso» durante la recarga posterior a la acción y
  «Actualizar» no lo devuelven (tampoco el de un modelo); sin escrituras. Contra la entrega anterior fallan, por su
  comportamiento (el aviso sigue a la vista pasados los 5 s), los recorridos de teclado y táctil, el foco residual y el
  `:hover` táctil, en Chromium y WebKit. Para esperar el «toggle» del detalle (asíncrono) antes de avanzar el reloj se
  usa `alternarDetalle`.
- **`cabecera-anterior.spec.js`**: cabecera que se recoge y se amplía (apertura ampliada en «Importar» con el foco en el
  título; recogida se conserva al pegar → «Revisar», crear → «Lote» y cambiar de ficha; Tab no pasa por lo oculto; la
  lectura no se mueve; la barra de desplazamiento dentro del área; error del guardado entero; movimiento reducido;
  320, 360, 390, 768 y 1366 px) y pie «‹ 8 · Ficha 9 · 10 ›» (primera, última, una sola ficha, 120 fichas con números
  de tres cifras a 320, 360, 390, 430, 768 y 1366 px; ir a la anterior y volver conserva lo escrito y el lugar; «Guardar
  (N)» en el celular; sin escrituras). Lotes ficticios creados pegando publicaciones.
- **`pie-compacto-todas.spec.js`** (etapa 24): **pie compacto** con el aviso rutinario («Ver aviso» / «Plegar aviso»),
  con un aviso que pide actuar (entero; el foco va al campo), con la confirmación de cierre y sin aviso (al volver a
  abrir), a 320, 360, 390, 430, 768 y 1366 px: una fila desde 360 px en el celular, dos filas llenas cuando no cabe,
  44 px, sin solapes ni desbordes, pegado al borde inferior; guarda las medidas del pie y del área útil
  (`medidas-pie-chromium.json`). **«Todas las fichas»**: selector y tarjetas (sin formularios hasta desplegar), dos
  desplegadas con cambios independientes, plegar una sin tocar la otra, el modo y las desplegadas tras cambiar de vista y
  con la cabecera recogida, la ficha actual (la última desplegada o trabajada), «Una ficha» desde el pie, «Ver todas
  como tarjetas» desde «Más», «Ver sola» con su lugar de lectura, la posición de cada modo, el borrador al recargar, sin
  escrituras; un error que despliega su ficha y lleva al campo sin salir de «Todas», «N errores» en las demás, «Sugerir
  colores» con «Solo la ficha actual» (un color, en ambos modos), ajustes en bloque y «Guardar» con las fichas plegadas
  (14 de 14, una fuera del guardado); 200 fichas (pasar a «Todas», desplegar y escribir sin reconstruir las demás
  tarjetas; tiempos en `tiempos-chromium.json`) y una ficha de 13 colores desde un chat ficticio; 120 fichas en
  «Todas» a 320–1366 px sin desbordes. Emulación de Playwright, no dispositivos físicos.
- **`bloqueo-guardado.spec.js`** (etapa 24, correcciones): bloqueo de la edición mientras se guarda el lote, con
  peticiones **retenidas**: guardado detenido en la comprobación inicial de capacidad (`fn_plazo_capacidades`) y con
  otra ficha guardándose (`fn_admin_guardar_producto`, celular); desplegar una tarjeta pendiente, plegar y volver a
  desplegar, «Una ficha» / «Todas», «Ver sola», ir a otra ficha con los accesos del pie y con «Más fichas»: cada ficha
  montada tiene textos, precios, el mensaje, «Incluir en el guardado», opciones, duración y selección de archivos
  desactivados (con `data-bloqueo-guardado`, atenuados, sin cursor de escribir), la categoría con `aria-disabled` y sin
  abrirse, y la zona de fotos sin abrir el selector; la presentación (desplegar, «Ver sola», modo, «Recoger», cerrar,
  desplazamiento rápido) sigue disponible y no escribe. Al terminar se guardan las incluidas una vez cada una (sin
  reenvíos ni operaciones repetidas) y la que quedó fuera recupera la edición; una edición posterior se conserva al
  plegar, al cambiar de modo y al recuperar el borrador. Al fallar (la comprobación de la sesión se queda sin red) y al
  rechazarse una comprobación (el servidor sin la duración: «No se guardó nada») se recupera la edición, pero la
  duración conserva su **bloqueo propio** (`data-bloqueado`). Emulación de Playwright, no dispositivos físicos.
- **`lote-ficha-activa.spec.js`**: 15 fichas (una de 13 colores) desde un chat ficticio: una ficha activa con todos sus
  colores y fotos, pie «Ficha N» y «Más fichas», lo escrito y la posición conservados, quitar la activa, errores que
  llevan a su ficha, Guardar lote con todas; el pie en 320, 360, 390, 430, 768 y 1366 px con la activa al principio, en
  medio y al final: la actual, la anterior y la siguiente que existan (en celular y tableta, exactamente esas), botones de
  44 × 44 px, sin solaparse, sin desbordes y con «Guardar lote» a la vista.
- **`desplazamiento.spec.js`**: ↑/↓, «Ir al inicio» e «Ir al final» en el importador (1366 y 390 px) y el editor: solo se
  mueve la zona (no la página), lo escrito, la selección y el foco se conservan, extremos marcados, teclado y Escape, botones
  de 44 px; la barra no tapa controles, etiquetas, fotos, textos ni mensajes (arriba, en posiciones intermedias, durante un
  desplazamiento suave y al final) y está entera en el margen reservado (importador y editor, también a 390 px); colores
  del editor como tarjetas completas.
- **`sugerir-colores.spec.js`**: fotos SINTÉTICAS (prueban el comportamiento, no la precisión con fotos reales): procedencia
  (mensaje, memoria, análisis local, «Por revisar»), nada del análisis preseleccionado, corrección a mano conservada, dos
  «NEGRO» independientes, sin «Usar también el tono…» y sin cambiar ningún tono ni «Círculo / Foto», nada en el inventario; alcance por fichas elegidas y
  propuestas conservadas al cambiar de ficha y de vista (390 px); memoria por proveedor y foto exacta, conflicto, exportación,
  lectura fallida; respuesta tardía, concurrencia 2, detener y analizador que falla; en el panel real, al cambiar de
  proveedor en «Novedades», lo buscado con el anterior se ve como tal en el lote, no se aplica, y al buscar de nuevo se
  conserva lo escrito y se recuerda con el nuevo.
- **`sugerir-colores-correcciones.spec.js`**: el MÓDULO real con un contexto de importador simulado (flujo con respuestas
  simuladas) y el ALMACENAMIENTO real (IndexedDB): lectura fallida que no sustituye «AZUL» y conflicto resuelto
  expresamente; cambio entre revisión y escritura (otra pestaña) como conflicto, y `confirmarColores` que no escribe si lo
  vigente no coincide; cambio de proveedor A → B y al Perfil general (la memoria de B intacta); lectura y análisis
  retenidos y escritura en curso; alcance «Solo la ficha actual» / «Las fichas que elijas», elegir todas y recuentos.
  Comprobaciones de comportamiento firmes y de texto blandas: contra la entrega anterior, cada prueba falla en el
  defecto. No mide la precisión del analizador.
- **`visor-colores.spec.js`** (etapa 24): visor de la foto de cada fila de «Sugerir colores» y retirada del tono, con fotos
  SINTÉTICAS verticales y horizontales: cada miniatura abre su foto (la correcta, completa, con su resolución real);
  zoom con botones, teclado, rueda, arrastre y doble clic; Escape, «Cerrar» y clic fuera cierran solo el visor (fondo
  bloqueado, foco devuelto); nombre, casilla y posición conservados; ambos alcances en «Una ficha» y «Todas»; 390, 360,
  320 px y horizontal (pantalla completa, «Cerrar» y controles a la vista y de 44 px); pellizco simulado con eventos de
  puntero y doble toque con los toques emulados de Playwright (**no es un dispositivo físico**); sin foto, carga
  fallida y respuesta tardía de una foto anterior; solo se liberan las URL del visor; perder la sesión cierra el visor;
  visor disponible durante un guardado retenido con la edición bloqueada (también en lo que se repinta); recuerdos
  antiguos con tono que solo cambian el nombre. Ninguna escritura ni análisis por usar el visor. Capturas en
  `CAPTURAS_VISOR`.
- **Una ficha activa en las pruebas anteriores:** `ficha(page, n)` (ayudas20) es la ficha por su número; `seguirLasVistas`
  la activa desde el pie si no es la activa (y, con un filtro sin número, prueba las fichas del lote). Para contar las
  fichas del lote: `totalFichas(page)` (lee `#imp-fichas[data-total]`); `irAFicha(page, nombre)` usa «Más fichas».
