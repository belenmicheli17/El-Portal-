# Diccionario de Datos — El Portal Veterinario

> **Nota para IA:** Este archivo define la estructura de datos en Firestore. Respetá siempre estos campos y tipos al generar o modificar código que interactúe con la base de datos. Si el código y este archivo no coinciden, manda el código: comprobalo y actualizá este archivo. Para reglas visuales, consultar el Manual de Identidad UI. Para flujos de pago, consultar plan-pagos.md.

> **Última revisión contra el código:** 28/12/2026 (rama `pruebas`). Se revisó leyendo el código, no la base de Firebase: puede haber datos viejos guardados que acá no figuran.
> **⚠️ Sin uso** = el código ya no lo lee ni lo escribe (se buscó en `src/`, `api/` y `functions/`).
> Los módulos de proveedores, capacitaciones y publicaciones científicas (papers) no están en uso y no se revisaron a fondo (ver sección 17).

---

## 1. Colección: `profesionales`
Perfil público de cada profesional (lo puede leer cualquiera, sin sesión). El id del documento es el `uid` de Auth. Lo crea el registro (`Onboarding.jsx`) y el editor (`editor-profesional.jsx`) lo reescribe entero al guardar.

| Campo | Tipo | Descripción |
|---|---|---|
| `nombre` | String | Solo el nombre de pila (sin título ni apellido) |
| `apellido` | String | Apellido |
| `nombreCompleto` | String | Nombre y apellido juntos |
| `slug` | String | URL amigable del perfil (Ej: mercedes-arenas). Se arma una vez y queda fijo. La Cartilla lo usa como id para armar la ruta `/profesional/:slug` |
| `tituloGenero` | String | `'veterinaria'`, `'veterinario'` o `''` |
| `foto` | String | URL de la imagen de perfil en Firebase Storage (si falla la subida puede quedar en Base64 hasta el próximo guardado) |
| `fotosPerfil` | Array de Strings | Historial de URLs de fotos de perfil recortadas |
| `especialidad` | String | Especialidad principal |
| `matricula` | String | Número de matrícula |
| `tipoMatricula` | String | `'MP'` o `'MN'` |
| `matricula2` | String | Segunda matrícula, o `''` |
| `tipoMatricula2` | String | `'MP'`, `'MN'` o `''` |
| `provincia` | String | Ubicación base |
| `bio` | String | Descripción o resumen profesional |
| `atiendeDomicilio` | Boolean | Si hace visitas a domicilio |
| `urgenciasDomicilio` | Boolean | Si hace urgencias a domicilio (filtro de la Cartilla) |
| `atiendeVirtual` | Boolean | Si atiende por consulta virtual (filtro de la Cartilla) |
| `turnoVirtualTipo` | String | Cómo se piden los turnos virtuales: `'whatsapp'` (por defecto) o `'link'` |
| `turnoVirtualLink` | String | Link para pedir turno virtual (si `turnoVirtualTipo` es `'link'`) |
| `animalesExoticos` | Array de Strings | Animales exóticos que atiende (filtro de especialidades). Solo se guardan si está elegida esa especie en `servicios` |
| `animalesCampo` | Array de Strings | Animales de campo que atiende (filtro de especialidades). Ídem |
| `emailContacto` | String | Correo para recibir consultas. Solo tiene valor si es «Todo público»; si no, queda `''` y el mail va a `privado` |
| `emailVisibilidad` | String | `'todos'` o `'registrados'` (un `'nadie'` viejo se toma como `'registrados'`) |
| `whatsappActivo` | Boolean | Si muestra el botón de WhatsApp |
| `whatsappNum` | String | `54` + número, sin el '+'. Queda `''` si no es «Todo público» |
| `whatsappVisibilidad` | String | `'todos'`, `'registrados'` o `'nadie'` (si atiende a domicilio o virtual, es `'todos'`) |
| `instagram` | String | URL del perfil de Instagram |
| `tiktok` | String | URL del perfil de TikTok |
| `linkedin` | String | URL del perfil de LinkedIn |
| `facebook` | String | URL de la página de Facebook |
| `visible` | Boolean | Nace en `false` (pendiente de verificación, no aparece en la Cartilla); la admin lo pone en `true` al aprobar. Si el campo no existe, el perfil se muestra igual |
| `planActual` | String | `'pro'` o `'gratis'` (determina qué secciones se muestran). Puede no existir |
| `socioVitalicio` | Boolean | Socio vitalicio. Solo lo cambia la admin (al aprobar o desde el panel de usuarios, que lo cambia también en `usuarios`). La persona no puede tocarlo: el editor conserva el valor guardado |
| `numeroFundador` | Number | Número de socio fundador. Lo pone la admin |
| `cuentaEmail`, `cuentaPassword`, `cuentaTelefono` | String | ⚠️ Sin uso. Desde el 28/12/2026 el editor ya no los guarda (el mail de acceso vive en `usuarios`). Pueden quedar en perfiles que todavía no volvieron a guardar: se borran solos al guardar |

### Sub-estructuras

**`zonas`** — Lugares de atención (Array de objetos)
- `id`: Number
- `nombre`: String (Ej: Zona Norte)
- `clinicas`: Array de objetos:
  - `id`: Number
  - `nombrePropio`: String (nombre del lugar)
  - `direccion`: String
  - `barrio`: String
  - `placeId`: String (id de Google Maps)
  - `telefono`: String
  - `nombre`: String (formato viejo; se lee si no hay `nombrePropio`)
  - `provincia`, `localidad`: String (los leen la Cartilla y `api/seo.js`, pero hoy ningún formulario los escribe; solo están en lugares viejos)
  - `linkMaps`: ⚠️ Sin uso

**`servicios`** — Especialidades actuales. En perfiles nuevos es un objeto de objetos (igual que en `clinicas`); en perfiles viejos es un Array de objetos `{ id, titulo, desc, icono }`, que solo se lee. La Cartilla lee los dos formatos.
- Formato nuevo: `{ [idGrupo]: { activo: Boolean, subOpcionesSeleccionadas: Array de Strings, serviciosPersonalizados: Array de Strings, desc: String (máx. 200) } }`

**`trayectoria`** — Historial académico y logros
- `id`: Number
- `titulo`: String
- `desc`: String
- `extra`: String (opcional, datos adicionales)
- `visible`: ⚠️ Sin uso (ni el perfil ni el editor lo miran: no oculta el ítem)

**`casos`** — Casos clínicos destacados
- `id`: Number
- `nombre`: String
- `patologia`: String
- `desc`: String
- `fotos`: Array de Strings (URLs de Firebase Storage)

**`galeria`** — Fotos del perfil
- `id`: Number
- `url`: String
- `epigrafe`: String
- `storagePath`: String
- `esSensible`: Boolean (foto que puede impresionar)

### Subcolección `profesionales/{uid}/privado`
Contacto que la persona no quiere mostrar a todo el público. Lo escribe `utils/contactoPrivado.js` (desde el registro y el editor) y se reescribe entero.
- Documento `colegas`: `emailContacto` y/o `whatsappNum` en «Solo colegas». Lo leen las cuentas verificadas, la dueña y la admin.
- Documento `oculto`: `whatsappNum` en «Nadie». Solo la dueña y la admin.

---

## 2. Colección: `clinicas`
Perfil público de cada clínica. El id del documento es el `uid` (en clínicas viejas es el slug, con el dueño en el campo `uid`). La crea el registro (`OnboardingClinica.jsx`); el editor (`editor-clinica.jsx`) guarda solo sus campos, sin pisar los demás.

### Identidad y Gestión
| Campo | Tipo | Descripción |
|---|---|---|
| `uid` | String | uid de la cuenta dueña |
| `nombre` | String | Nombre de la clínica |
| `descripcion` | String | Bajada corta (el registro pide mín. 30 letras) |
| `historia` | String | Historia institucional |
| `añosExperiencia` | Number o null | Años de trayectoria |
| `foto` | String | URL del **logo** (Firebase Storage) |
| `portada` | String | URL de la foto de portada |
| `slug` | String | URL amigable (Ej: clinica-veterinaria-palermo), ruta `/clinica/:slug` |
| `planActual` | String | `'pro'` o `'gratis'` (el editor toma un `'free'` viejo como gratis). El registro no lo escribe |
| `visible` | Boolean | Nace en `false` (pendiente de verificación, no aparece en la Cartilla); la admin lo pone en `true`. Si el campo no existe, se muestra igual |
| `socioVitalicio` | Boolean | Lo pone la admin al aprobar o desde el panel de usuarios |
| `numeroFundador` | Number | Lo pone la admin |
| `ultimaEdicion` | Timestamp | Última vez que se guardó (registro y editor). Nadie lo lee |
| `googleSitioListo` | Boolean | La admin ya propuso el link del perfil en Google (`admin/GoogleClinicas.jsx`) |
| `subtitulo` | String | ⚠️ Sin uso |
| `cuentaEmail`, `cuentaPassword`, `cuentaTelefono` | String | ⚠️ Sin uso: hoy nada los escribe ni los lee en clínicas (puede haber restos viejos en Firebase) |

### Ubicación, Horarios y Contacto
| Campo | Tipo | Descripción |
|---|---|---|
| `direccion` | String | Dirección física (de Google) |
| `placeId` | String | Id del lugar en Google Maps |
| `lat` / `lng` | Number o null | Coordenadas |
| `provincia` | String | Provincia (la Cartilla la usa para buscar por zona) |
| `localidad` | String | Ciudad o localidad (la Cartilla la usa para buscar por zona) |
| `barrio` | String | Barrio (la Cartilla lo usa para buscar por zona) |
| `zonaBA` | String | Zona de Buenos Aires (Norte, Sur, Oeste, Interior). Solo el editor; precarga las ofertas de la Bolsa |
| `codigoPostal` | String | Solo lo lee `api/seo.js`; ningún formulario lo escribe |
| `telefono` | String | Teléfono principal |
| `whatsapp` | String | `54` + número |
| `email` | String | Correo de contacto público |
| `sitioWeb` | String | URL del sitio web |
| `atiendeDomicilio` | Boolean | Si hace visitas a domicilio |
| `guardia24hs` | Boolean | Si tiene guardia las 24 hs |
| `telefonoGuardia` | String | Teléfono de guardia (`54` + número) |

### Sub-estructuras

**`redes`** — Objeto
- `instagram`, `facebook`, `tiktok`, `linkedin`: String (URL)

**`horarios`** — Objeto. Las horas se guardan como texto de 2 dígitos (Ej: `"09"`)
- `semanaDesde` / `semanaHasta`: String (apertura y cierre de lunes a viernes)
- `semanaDesde2` / `semanaHasta2`: String (turno tarde, solo si cortan al mediodía)
- `sabadoDesde` / `sabadoHasta`: String
- `corte`: Boolean (si cortan al mediodía; solo lo guarda el editor)
- `sabadoAbre`: Boolean (si abre los sábados; solo lo guarda el editor)

**`sedes`** — Otras sucursales (opcional)
- `id`: Number
- `nombre`: String
- `direccion`: String
- `placeId`: String
- `provincia`, `localidad`, `barrio`: String
- `lat`, `lng`: Number

**`staff`** — Equipo profesional
- `id`: Number
- `nombre`: String
- `tipoMatricula`: String (`'MP'` o `'MN'`)
- `matricula`: String
- `especialidad`: String
- `bio`: String
- `foto`: String (URL Firebase Storage)
- `profesionalUid`: String (siempre se guarda `''`; ⚠️ sin uso real)

**`servicios`** — Mapa de servicios activos
- Estructura: objeto de objetos `{ [idGrupo]: { activo: Boolean, subOpcionesSeleccionadas: Array de Strings, serviciosPersonalizados: Array de Strings, desc: String } }`
- `serviciosPersonalizados`: servicios que la clínica escribe a mano
- Dentro de `atencion_por_especie` además van `animalesExoticos` y `animalesCampo` (Arrays de Strings), que alimentan el filtro de la Cartilla
- `detalleHolistico`: ⚠️ Sin uso (el campo real es `desc`)

**`galeria`** — Fotos
- `id`: Number
- `url`, `epigrafe`, `storagePath`: String
- `esSensible`: Boolean

**`casos`** — Casos clínicos
- `id`: Number
- `nombre`, `patologia`, `desc`: String
- `fotos`: Array de Strings
- `esSensible`: Boolean

**`faqs`** — Preguntas frecuentes
- `id`: Number (o `'sug-0'`, `'sug-1'`… en las sugeridas)
- `pregunta`: String
- `respuesta`: String
- `isDefault`: Boolean

**`urgencias`** — Protocolo de emergencias. **Solo se lee**: ningún formulario lo escribe; si no existe, el perfil muestra un texto por defecto
- `paso`: String (Ej: "01")
- `titulo`: String
- `desc`: String

---

## 3. Colección: `alumnos`
Perfil de estudiantes de veterinaria (el id del documento es el uid). Cuenta gratuita: no aparecen en la Cartilla ni en Google (link público no listado en `/alumno/:slug`). En la Bolsa se postulan solo a búsquedas de asistente y pueden marcarse disponibles. Se crea en el cuestionario `/onboarding-alumnx`, que también sirve de editor.

| Campo | Tipo | Descripción |
|---|---|---|
| `uid` | String | uid de Auth (igual al id del documento) |
| `nombre` | String | Nombre |
| `apellido` | String | Apellido |
| `nombreCompleto` | String | Nombre y apellido juntos |
| `slug` | String | Link del perfil (`/alumno/slug`); se arma una vez y queda fijo |
| `tituloGenero` | String | Cómo se identifica: `'alumna'`, `'alumno'`, `'alumnx'` o `''` (se muestra «Alumno/a») |
| `foto` | String | URL de la foto en Storage (`alumnos/{uid}/`) |
| `universidad` | String | Facultad o universidad |
| `provincia` | String | Provincia donde vive (también filtra los avisos de ofertas nuevas) |
| `presentacion` | String | Presentación (mín. 30, máx. 400 letras) |
| `redes` | Objeto | `{ instagram: URL, linkedin: URL }` (opcionales, se ven en el perfil) |
| `visible` | Boolean | Nace en `false`; la admin lo pone en `true` al verificar el certificado, y en `false` cuando la pasa a profesional |
| `fechaCreacion` | Timestamp | Cuándo se creó el perfil (nadie lo lee) |

### Sub-estructuras

**`trayectoria`** — Experiencia (prácticas, pasantías, ayudantías, voluntariados), opcional
- `id`: Number
- `titulo`: String (Ej: "Pasantía en guardia")
- `desc`: String (Ej: "Clínica del Parque, 2025")
- `detalle`: String (opcional, máx. 300 letras: qué hacía o qué aprendió)

**`galeria`** — Hasta 4 fotos
- `url`: String
- `texto`: String (máx. 100)
- Formato viejo: solo la URL como texto

**`lugares`** — Lugares donde trabajó o hizo prácticas (de Google)
- `id`: String (igual al `placeId`)
- `placeId`: String
- `nombre`: String
- `direccion`: String

### Datos del alumno/a que van en otros lugares
- `usuarios/{uid}`: `rol: 'alumnx'`, `whatsapp` (privado, solo para avisarle la aprobación), `universidad`, `pideSerProfesional` + `fechaPedidoProfesional` (cuando avisa que se recibió).
- `verificaciones/{uid}`: `tipo: 'alumnx'`; `tituloPath` es el comprobante de que cursa (certificado de alumno regular u otro), en la carpeta privada `titulos/{uid}/`.
- `profesionalesDisponibles/{uid}`: si se marca disponible, va con `puesto: 'asistente'`, `areas: []`, `tituloGenero` y `universidad`.

---

## 4. Colección: `usuarios`
Ficha privada de cada cuenta (la leen la dueña y la admin). El id es el uid. La crean `Login.jsx` o `utils/completarCuenta.js`. La persona no puede cambiarse `rol`, `estado`, `socioVitalicio` ni `esPrueba`.

### Cuenta
| Campo | Tipo | Descripción |
|---|---|---|
| `nombre` | String | Profesional: nombre de pila. Clínica: nombre de la clínica. Alumno/a: nombre completo |
| `apellido` | String | Solo profesionales |
| `nombreCompleto` | String | Profesionales y clínicas |
| `email` | String | Mail de acceso (lo actualiza también `api/cambiar-email.js`) |
| `rol` | String | `'profesional'`, `'clinica'`, `'alumnx'`, `'proveedor'` o `'admin'` |
| `estado` | String | `'pendiente'`, `'activo'` o `'suspendido'` (`'baja'` solo se lee) |
| `slug` | String | Copia del slug del perfil |
| `fechaRegistro` | String (fecha ISO) | Cuándo se registró |
| `aceptaTerminos` | Boolean | Aceptó los términos |
| `fechaAceptacionTerminos` | String (fecha ISO) | Cuándo los aceptó |
| `socioVitalicio` | Boolean | Socio vitalicio (lo pone la admin; el panel lo copia también al perfil público). Lo cuentan `api/cupos-vitalicios.js` y `api/cupos-clinicas.js` |
| `esPrueba` | Boolean | Cuenta de prueba (se marca a mano en Firebase; el código no lo escribe) |

### Registro (onboarding)
| Campo | Tipo | Descripción |
|---|---|---|
| `onboardingCompleto` | Boolean | Terminó el registro. Si no existe, es una cuenta vieja |
| `onboardingPaso` | Number | Paso en el que quedó |
| `onboardingOrden` | Number | Versión del orden de pasos (profesionales y clínicas) |
| `onboardingFecha` | String (fecha ISO) | Última vez que avanzó |
| `comoLlego` | String | Cómo conoció el Portal |
| `comoLlegoOtro` | String | Texto si eligió «Otro» |
| `matricula` | String | Matrícula (panel de usuarios y pantalla vieja de `Ecosistema.jsx`) |
| `directorNombre`, `directorMatricula`, `directorTipoMatricula`, `directorProvincia` | String | Solo clínicas: datos del director/a técnico/a |
| `universidad` | String | Solo alumnos/as |
| `whatsapp` | String | Solo alumnos/as, privado (`54` + número) |
| `pideSerProfesional` | Boolean | El alumno/a avisó que se recibió |
| `fechaPedidoProfesional` | String (fecha ISO) | Cuándo lo avisó (nadie lo lee) |
| `direccion`, `cuit` | String | Dudoso: los edita el panel de usuarios solo si ya venían cargados |
| `facultad`, `directorFacultad`, `motivoRechazo` | String | ⚠️ Solo los escribe la pantalla vieja de `Ecosistema.jsx` (cuentas sin solicitud de verificación); nadie los lee desde acá |

### Avisos, recordatorios y uso
| Campo | Tipo | Descripción |
|---|---|---|
| `tourVisto` | Objeto | `{ ecosistema, cartilla, capacitaciones }` (Boolean): qué tours guiados ya vio |
| `tooltipHintVisto` | Boolean | Ya vio la ayuda de los editores |
| `avisosBolsa` | Boolean | `false` = no quiere mails de ofertas nuevas (`CajaBolsaEditor.jsx`, `api/baja-avisos.js`) |
| `avisosPush` | Boolean | Activó los avisos en el celular |
| `avisosDesactivados` | Boolean | Desactivó los avisos |
| `avisosDesactivadosFecha` | String (fecha ISO) | Cuándo (nadie lo lee) |
| `avisoRecordatorioEnviado` / `avisoRecordatorioFecha` | Boolean / String | Aviso push de «te falta poco» (`api/_avisoOnboarding.js`) |
| `recordatorioEnviado` / `recordatorioFecha` / `recordatorioMessageId` | Boolean / String / String | Mail de registro a medias (`api/recordatorio-onboarding.js`) |
| `recordatorioError` / `recordatorioErrorFecha` | String / String | Si ese mail falló (la fecha nadie la lee) |
| `perfilRecordatorioEnviado` / `perfilRecordatorioFecha` | Boolean / String | Mail para completar el perfil (`api/recordatorio-perfil.js`) |
| `perfilListoMailEnviado` / `perfilListoMailOmitido` / `perfilListoMailFecha` | Boolean / Boolean / String | Mail «tu perfil ya está listo» (ídem) |
| `volvioPor` / `volvioFecha` | String / Timestamp | Por qué aviso volvió: `'mail-te-falta-poco'` o `'aviso-4-dias'` (`BannerDesdeAviso.jsx`) |
| `cv` | Objeto | CV subido para la Bolsa (`CajaCV.jsx`). Ver abajo |

### Sub-estructuras

**`cv`**
- `url`: String
- `ruta`: String (Storage)
- `nombre`: String
- `tamano`: Number
- `tipo`: String
- `subidoEn`: Number (milisegundos)

### Subcolección `usuarios/{uid}/dispositivosPush`
Un documento por celular o navegador con avisos activados; el id es el token. Lo escribe `utils/avisosPush.js`; lo leen `functions/index.js` y `api/_avisoOnboarding.js`, que borran los tokens vencidos.
- `token`: String
- `dispositivo`: String (navegador, máx. 160)
- `actualizadoEn`: Timestamp

---

## 5. Colección: `verificaciones`
Estado de la revisión de cada cuenta. El id es el uid. La crea la persona en el registro (profesional, clínica o alumno/a); puede existir solo con el título, todavía sin `estado`. Cuando cambia, `functions/index.js` avisa a la admin (nueva solicitud) o a la persona (cuenta verificada). El panel la borra al pasar un alumno/a a profesional.

| Campo | Tipo | Descripción |
|---|---|---|
| `estado` | String | `'pendiente'`, `'verificado'` o `'rechazado'` |
| `tipo` | String | `'clinica'` o `'alumnx'`. **Si no existe, es profesional** |
| `tituloPath` | String | Ruta privada del título o comprobante en Storage (`titulos/{uid}/`) |
| `tituloNombre` | String | Nombre del archivo |
| `tituloSubidoEn` | Timestamp | Cuándo lo subió (nadie lo lee) |
| `enviadoEn` | Timestamp | Cuándo mandó la solicitud (el panel ordena por esto) |
| `revisadoEn` | Timestamp | Cuándo lo revisó la admin (nadie lo lee) |
| `motivoRechazo` | String | Motivo, si se rechazó |
| `datosEnviados` | Objeto | Copia de lo que mandó para revisar. Ver abajo |

### Sub-estructuras

**`datosEnviados`**
- Todos: `comoLlego` (si es «Otro»: `"Otro: ..."`), `nombreCompleto`, `provincia`
- Profesional: `matricula`, `tipoMatricula`, `matricula2`, `tipoMatricula2`
- Clínica: `directorNombre`, `matricula`, `tipoMatricula`, `direccion` (acá `provincia` es la de la matrícula)
- Alumno/a: `universidad`

---

## 6. Colección: `ofertasEmpleo`
Búsquedas de personal de la Bolsa de trabajo. Id automático. La crea la clínica en `FormularioOferta.jsx`. Dura 30 días.

| Campo | Tipo | Descripción |
|---|---|---|
| `creadorId` | String | uid de quien la publicó |
| `rol` | String | Puesto: `'veterinario'`, `'asistente'` o `'peluquero'` (en ofertas viejas también `'recepcion'` o `'alumno'`) |
| `puestoTexto` | String | Nombre del puesto escrito a mano (opcional). Si está, es el título |
| `areas` | Array de Strings | Especialidades; `[]` en puestos sin especialidad |
| `jornada` | Array de Strings | `'Guardia en clínica general (diurna)'`, `'Guardia 24 h (nocturna)'`, `'Reemplazo'`, `'A convenir'` |
| `notaJornada` | String | Aclaración de la jornada |
| `horario` | Array de Strings | `'Mañana'`, `'Tarde'`, `'Noche'`, `'Fines de semana'`, `'Rotativo'`, `'A convenir'` |
| `notaHorario` | String | Aclaración del horario |
| `experiencia` | String | `'Sin experiencia (junior)'`, `'1 a 3 años'`, `'Más de 3 años'` o `'Especialista'` |
| `descripcion` | String | Sobre el puesto |
| `requisitos` | Array de Strings | Requisitos |
| `equipo` | Array de Strings | Equipamiento con el que cuenta la clínica |
| `clinicaNombre` | String | Copia del nombre de la clínica |
| `clinicaFoto` | String | Copia de la URL de su foto |
| `clinicaSlug` | String | Copia de su slug |
| `ubicacionId` | String | `'principal'`, el id de una sede u `'otra'` |
| `direccion` | String | Dirección del puesto |
| `provincia`, `localidad`, `barrio` | String | Ubicación |
| `zonaBA` | String | Solo en Buenos Aires: `'Zona Norte'`, `'Zona Sur'`, `'Zona Oeste'` o `'Interior de la provincia'` |
| `placeId` | String | Id del lugar en Google Maps |
| `lat` / `lng` | Number o null | Coordenadas |
| `estado` | String | `'activo'`, `'esperando'` (cuenta sin verificar) o `'pausado'` (la pausa la admin). «Vencida» no se guarda: se calcula |
| `vencimientoMillis` | Number | Fecha de vencimiento en milisegundos |
| `publicadaEn` | Timestamp | Cuándo salió publicada (se reescribe al aprobar una en espera) |
| `createdAt` | Timestamp | Cuándo se creó (el panel ordena por este campo) |
| `actualizadaEn` | Timestamp | Última edición (nadie lo lee) |
| `avisoEnviado` | Boolean | Ya salió el mail de aviso de oferta nueva (`api/aviso-oferta.js`) |
| `compartidaEnRedes` | Boolean | La marca la admin en Gestión Bolsa |

### Subcolección `ofertasEmpleo/{id}/privado` (documento `contacto`)
- `tipoContacto`: Array de Strings (`'whatsapp'`, `'email'`)
- `whatsapp`: String (`54` + número, o vacío)
- `email`: String (o vacío)

---

## 7. Colección: `profesionalesDisponibles`
Profesionales y estudiantes que se marcan disponibles en la Bolsa. El id es el uid. Lo crea `FormularioDisponible.jsx`.

| Campo | Tipo | Descripción |
|---|---|---|
| `creadorId` | String | uid (igual al id) |
| `nombre`, `foto`, `slug` | String | Copias del perfil |
| `especialidad` | String | Especialidad principal (vacío en estudiantes) |
| `areas` | Array de Strings | Hasta 3; `[]` en estudiantes |
| `notaAreas` | String | Aclaración sobre las especialidades |
| `puesto` | String | `'veterinario'` o `'asistente'` (estudiantes) |
| `tituloGenero` | String | Solo estudiantes |
| `universidad` | String | Solo estudiantes |
| `provincia` | String | Provincia |
| `zonas` | Array de objetos | Zonas donde busca (hasta 6). Ver abajo |
| `jornada`, `horario` | Array de Strings | Mismos valores que en `ofertasEmpleo` |
| `experiencia` | String | Mismos valores que en `ofertasEmpleo` |
| `buscando` | String | Qué está buscando |
| `estado` | String | `'activo'`, `'esperando'` o `'pausado'` |
| `vencimientoMillis` | Number | Vencimiento en milisegundos |
| `publicadaEn` | Timestamp | Publicación |
| `createdAt` | Timestamp | Creación |
| `actualizadaEn` | Timestamp | Última edición |
| `compartidaEnRedes` | Boolean | La marca la admin (los estudiantes cuentan como ya compartidos) |

### Sub-estructuras

**`zonas`**
- `localidad`, `barrio`, `provincia`: String
- `placeId`: String

**Subcolección `privado` (documento `contacto`)**
- `tipoContacto`: Array de Strings (`'whatsapp'`, `'email'`; en datos viejos puede haber `'perfil'`, que se ignora)
- `whatsapp`: String
- `email`: String
- `mostrarCV`: Boolean
- `cvUrl`: String (link `/cv/...`; vacío si no muestra el CV. Lo actualiza `CajaCV.jsx`)

---

## 8. Colección: `postulaciones`
Una por persona y oferta. Id `ofertaId_uid`. La crea `VentanaPostulacion.jsx`. Cuando se crea o la clínica la mira, `functions/index.js` manda avisos.

| Campo | Tipo | Descripción |
|---|---|---|
| `ofertaId` | String | Id de la oferta |
| `clinicaId` | String | uid de quien publicó la oferta |
| `clinicaNombre` | String | Nombre de la clínica |
| `puesto` | String | Texto del puesto (no el código, como en `profesionalesDisponibles`) |
| `postulanteId` | String | uid de quien se postula |
| `nombre` | String | Nombre |
| `slug` | String | Slug del perfil |
| `conCV` | Boolean | `true` = mandó CV; `false` = mandó el perfil |
| `cvRuta`, `cvTipo`, `cvNombre` | String | Datos del CV en Storage (vacíos si mandó el perfil) |
| `perfilUrl` | String | Link al perfil (vacío si mandó CV) |
| `mensaje` | String | Mensaje escrito |
| `via` | String | `'whatsapp'` o `'mail'` (nadie lo lee) |
| `estado` | String | `'nueva'`, `'interesa'` o `'descartada'` (lo cambia la clínica) |
| `creadaEn` | Timestamp | Fecha |

---

## 9. Colección: `accesosCV`
Permiso para que una clínica abra el CV de quien se postuló. Id `clinicaId_uidPostulante`. Lo crea `VentanaPostulacion.jsx`, solo cuando la persona manda el CV (no cuando manda el perfil); lo leen solo las reglas de Storage (`docs/reglas/storage.rules`).

| Campo | Tipo | Descripción |
|---|---|---|
| `clinicaId` | String | uid de la clínica |
| `postulanteId` | String | uid del postulante |
| `ofertaId` | String | Última oferta de esa clínica a la que se postuló |
| `actualizadoEn` | Timestamp | Fecha |

---

## 10. Colección: `reportes`
Bandeja de avisos del panel admin (problemas, sugerencias, errores y la lista de espera de proveedores). Id automático. La crean `BotonAvisarProblema.jsx`, `BuzonSugerencias.jsx`, `utils/registrarErrores.js` y `CartillaProveedores.jsx`. Se puede crear sin sesión. Al crearse una de lista de espera, `functions/index.js` avisa a la admin.

| Campo | Tipo | Descripción |
|---|---|---|
| `lugar` | String | `'bolsa'`, `'ingreso'`, `'completar-cuenta'`, `'sugerencia'`, `'error-js'`, `'lista-espera-proveedores'` (`'otro'` de respaldo) |
| `detalle` | String | Error, mensaje o datos (máx. 300). En la lista de espera: `nombre · rubro · contacto` |
| `ruta` | String | Página donde pasó (máx. 200) |
| `uid` | String | uid, o vacío si no había sesión |
| `email` | String | Mail de la sesión, o vacío |
| `navegador` | String | Navegador (máx. 200) |
| `fecha` | Timestamp | Fecha del servidor |
| `estado` | String | `'nuevo'` o `'resuelto'` |

---

## 11. Colección: `redes`
Fotos y videos para compartir a mano en redes (sección «Redes» del panel). Id `AAAA-MM-DD_HHMM` (los viejos: `AAAA-MM-DD_HHMM_red`). La crea la función `revisarRedes` (`functions/index.js`) leyendo la carpeta de Drive; la admin solo cambia `compartida`.

| Campo | Tipo | Descripción |
|---|---|---|
| `fechaHora` | Timestamp | Cuándo hay que publicar |
| `red` | String | Primera red: `'historia-ig'`, `'post-ig'`, `'historia-fb'` o `'estado-wa'` (nadie lo lee) |
| `redNombre` | String | Nombre legible de esa red |
| `redesNombres` | Array de Strings | Todas las redes |
| `nota` | String | Tema (opcional) |
| `archivos` | Array de objetos | Piezas. Ver abajo |
| `creadaEn` | Timestamp | Se reescribe con cada archivo nuevo (nadie lo lee) |
| `avisoEnviado` | Boolean | Ya salió el aviso de 10 minutos antes |
| `compartida` | Boolean | «Ya la subí» |
| `indicaciones` | String | Texto del Doc de indicaciones (máx. 4000) |
| `indicacionesDriveId` | String | Id de ese Doc |
| `indicacionesVersion` | String | Fecha de modificación del Doc |

### Sub-estructuras

**`archivos`**
- `driveId`: String
- `ruta`: String (Storage)
- `tipo`: String (Ej: `image/jpeg`)
- `nombre`: String
- `redes`: Array de Strings
- `redesNombres`: Array de Strings
- `tema`: String (nadie lo lee)

**Documento especial `redes/_estado`** — Cómo salió la última revisión de Drive (no es una publicación)
- `ok`: Boolean
- `enCarpeta`: Number
- `nuevos`: Number
- `ignorados`: Array de objetos `{ nombre, motivo }`
- `indicaciones`: Number (solo si cargó alguna; ojo: en las publicaciones `indicaciones` es texto)
- `error`: String (solo si falló)
- `detalle`: String (solo si falló)
- `revisadoEn`: Timestamp

---

## 12. Colección: `clarity`
Resumen diario de uso del sitio (Microsoft Clarity), para «Uso del sitio» del panel. Id = fecha `AAAA-MM-DD`. Lo guarda `functions/index.js`. Se conservan 30 días.

| Campo | Tipo | Descripción |
|---|---|---|
| `trafico`, `paginas` | Array de objetos | Visitas por página |
| `clicsMuertos`, `clicsBronca`, `vueltaRapida`, `clicsError`, `erroresPagina`, `scrollExcesivo`, `tiempo`, `scroll` | Array de objetos | Otras métricas (solo las que mande Clarity). El panel actual no las muestra |
| `total` | Objeto | Totales del día. Ver abajo |
| `actualizado` | Timestamp | Cuándo se guardó (nadie lo lee) |

### Sub-estructuras

**Cada ítem de las listas** (hasta 25)
- `pagina`: String
- `valor`: Number
- `porcentaje`: Number (opcional)
- `bots`: Number (opcional)

**`total`**
- `sesiones`, `bots`, `usuarios`: Number
- `paginasPorVisita`: Number
- `dispositivos`: Objeto opcional `{ celular, compu, tablet, otros }`

---

## 13. Colección: `settings`

**Documento `globales`** — Configuración del sitio. Lo guarda `admin/Configuracion.jsx`; lo leen `Navbar.jsx`, `Footer.jsx` y `Capacitaciones.jsx`. Lectura pública.

| Campo | Tipo | Descripción |
|---|---|---|
| `mostrarBanner` | Boolean | Muestra el banner de arriba |
| `textoBanner` | String | Texto del banner |
| `comisionCapacitaciones` | String | Porcentaje (arranca en `'10'`). Solo para capacitaciones |
| `emailSoporte` | String | Mail de soporte del pie |
| `instagramUrl` | String | Instagram del pie |

**Documento `avisosNovedades`** — Lo escribe la función `avisarNovedades`; lo lee `admin/Novedades.jsx`. Las novedades en sí están en `public/novedades.json` (`id`, `fecha`, `titulo`, `bajada`, `boton`, `link`, `aviso`, `dibujo`, `ejemplo`).

| Campo | Tipo | Descripción |
|---|---|---|
| `enviadas` | Map | Id de cada novedad ya avisada → fecha ISO del envío |

**Documento `mailPerfilListo`** — Lo crea y lee `api/recordatorio-perfil.js`, una sola vez, al activar el mail «tu perfil ya está listo».

| Campo | Tipo | Descripción |
|---|---|---|
| `lineaBaseFecha` | String (fecha ISO) | Cuándo se activó |
| `omitidosPrimeraVez` | Number | Cuentas que ya estaban al día y no recibieron el mail |

---

## 14. Medición anónima de la Cartilla
Las escribe `utils/medicion.js` y se ven en «Actividad de la Cartilla» del panel (`ActividadCartilla.jsx`). Id automático. No guardan quién fue.

**`busquedasCartilla`** — Cada búsqueda
| Campo | Tipo | Descripción |
|---|---|---|
| `texto` | String | Lo que escribió (máx. 80) |
| `pestana` | String | `'todos'`, `'especialistas'` o `'clinicas'` |
| `grupo` | String | Grupo de especialidad |
| `especialidades`, `zonas`, `extras` | Array de Strings | Filtros elegidos (hasta 10 cada uno) |
| `resultados` | Number | Cuántos resultados vio |
| `conSesion` | Boolean | Si había sesión |
| `dispositivo` | String | `'celular'` o `'compu'` |
| `fecha` | Timestamp | Fecha |

**`pasosCartilla`** — Cada paso del recorrido
| Campo | Tipo | Descripción |
|---|---|---|
| `tipo` | String | `'entrada'`, `'busco'`, `'abrio_perfil'` o `'contacto'` |
| `dispositivo` | String | `'celular'` o `'compu'` |
| `conSesion` | Boolean | Si había sesión |
| `fecha` | Timestamp | Fecha |

**`contactos`** — Cada vez que alguien toca un botón de contacto de un perfil
| Campo | Tipo | Descripción |
|---|---|---|
| `perfilId` | String | Id del perfil contactado |
| `tipoPerfil` | String | `'profesional'` o `'clinica'` |
| `canal` | String | `'whatsapp'`, `'mail'`, `'telefono'`, `'instagram'`, `'mapa'` o `'web'` |
| `desde` | String | De dónde llegó: `'cartilla'`, `'directo'`, `'sitio'`, `'google'`, `'instagram'`, `'facebook'`, `'whatsapp'` u `'otro'` |
| `conSesion` | Boolean | Si había sesión |
| `dispositivo` | String | `'celular'` o `'compu'` |
| `fecha` | Timestamp | Fecha |

**`toquesBotones`** — Cada toque en un botón importante del sitio (se ve en «Uso del sitio», `UsoDelSitio.jsx`)
| Campo | Tipo | Descripción |
|---|---|---|
| `boton` | String | Clave de la lista cerrada `BOTONES` de `utils/medicion.js` |
| `conSesion` | Boolean | Si había sesión |
| `dispositivo` | String | `'celular'` o `'compu'` |
| `fecha` | Timestamp | Fecha |

**`aperturasPerfil`** — Cada vez que se abre un perfil (una vez cada 30 min por perfil y aparato; no cuenta el propio ni las visitas de la admin)
| Campo | Tipo | Descripción |
|---|---|---|
| `perfilId` | String | Id del perfil abierto |
| `tipoPerfil` | String | `'profesional'` o `'clinica'` |
| `conSesion` | Boolean | Si había sesión |
| `dispositivo` | String | `'celular'` o `'compu'` |
| `fecha` | Timestamp | Fecha |

---

## 15. Colección: `avisosVisitantes`
Celulares sin cuenta (por ejemplo, tutores) que activaron los avisos del Portal. El id es el token. Lo escribe `utils/avisosPush.js`; desde el sitio nadie lo puede leer (solo las funciones). ⚠️ Todavía ninguna función les manda avisos a estos tokens (pendiente).

| Campo | Tipo | Descripción |
|---|---|---|
| `token` | String | Token del dispositivo |
| `plataforma` | String | `'ios'`, `'android'` u `'otro'` |
| `actualizadoEn` | Timestamp | Fecha |

---

## 16. Colección: `cuentasAvisadas`
Cuentas con el registro sin terminar a las que la admin ya les escribió. El id es el uid. Solo la maneja el servidor (`api/cuentas-sin-completar.js`).

| Campo | Tipo | Descripción |
|---|---|---|
| `fecha` | String (fecha ISO) | Cuándo se marcó |

---

## 17. Módulos sin uso (no revisados a fondo)
Estas partes del sitio no están en uso hoy. Se dejan documentadas tal como estaban, sin comprobar campo por campo.

### 17.1 Colección: `proveedores`
Guarda cuentas y vidrieras comerciales de empresas, distribuidoras, fabricantes y laboratorios. El documento se identifica con el `uid` del usuario de Auth. Ojo: `docs/reglas/firestore.rules` no tiene permisos para `proveedores`, así que si esas son las reglas publicadas, el editor no puede guardar.

#### Datos de Gestión Privados
| Campo | Tipo | Descripción |
|---|---|---|
| `cuentaEmail` | String | Correo de acceso (copia del mail de Auth) |
| `cuentaPassword` | String | ⚠️ Sin uso. Desde el 28/12/2026 el editor ya no lo guarda (nunca tuvo casillero). Puede quedar en documentos viejos |
| `cuentaTelefono` | String | Teléfono comercial (obligatorio en el editor) |
| `mp_access_token` | String | Token OAuth de Mercado Pago (solo si vincularon cuenta) |
| `estado_suscripcion` | String | `'activa'` \| `'inactiva'` \| `'pendiente'` |

#### Identidad Visual e Info Pública
| Campo | Tipo | Descripción |
|---|---|---|
| `nombre` | String | Nombre comercial (Ej: VetEquipamientos AR) |
| `razonSocial` | String | Nombre legal registrado |
| `cuit` | String | CUIT comercial (con o sin guiones) |
| `categoria` | String | Tipo de entidad: `'Distribuidor Oficial Nacional'` \| `'Fabricante Nacional'` \| `'Importador Directo'` \| `'Laboratorio Veterinario'` |
| `bioCorta` | String | Slogan para listados (máx. 150 caracteres) |
| `bioLarga` | String | Historia completa (mín. 20 caracteres, conserva saltos de línea) |
| `logo` | String | URL de Firebase Storage del logotipo |
| `fotoPortada` | String | URL de Firebase Storage del banner superior. **Nunca Base64.** |
| `slug` | String | URL amigable autogenerada (Ej: vetequipamientos-ar) |
| `verificado` | Boolean | Insignia de confianza, controlada por admin |

#### Multimedia
| Campo | Tipo | Descripción |
|---|---|---|
| `imagenNosotros` | String | URL de Firebase Storage (sede o equipo) |
| `videoNosotros` | String | URL externa (YouTube / Vimeo) |

#### Contacto, Ubicación y Redes
| Campo | Tipo | Descripción |
|---|---|---|
| `direccion` | String | Calle y localidad de la casa central |
| `mapaUrl` | String | Enlace de Google Maps |
| `horariosAtencion` | String | Rango horario en texto plano |
| `modalidadTexto` | String | Modalidades separadas por comas |
| `emailVentas` | String | Correo público para consultas comerciales |
| `whatsappActivo` | Boolean | Visibilidad del botón de WhatsApp |
| `whatsappVentas` | String | Número sin '+' para API de WhatsApp |
| `web` | String | URL del sitio institucional |
| `instagram` | String | URL de Instagram |
| `facebook` | String | URL de Facebook |

#### Filtros Comerciales (Arrays de Strings)
| Campo | Tipo | Valores válidos |
|---|---|---|
| `rubros` | Array de Strings | `'Alimentos y Dietas'`, `'Fármacos e Insumos'`, `'Equipamiento Médico'`, `'Descartables Hospitalarios'`, `'Instrumental Quirúrgico'`, `'Software y Tecnología'` |
| `zonaCobertura` | Array de Strings | Nombres de provincias de Argentina |
| `marcasRepresentadas` | String | Marcas separadas por comas |
| `linkCatalogo` | String | URL a PDF o carpeta de Drive |

#### Condiciones de Venta (Arrays de Strings)
| Campo | Tipo | Ejemplo |
|---|---|---|
| `envios` | Array de Strings | `["Envíos a todo el país", "Retiro en depósito local"]` |
| `pagos` | Array de Strings | `["Emitimos Factura A y B", "Desc. por Transferencia"]` |
| `garantia` | Array de Strings | `["Garantía oficial de fábrica", "Servicio técnico propio"]` |

#### Sub-estructura: `productosDestacados` (Array de objetos)
Lista ordenada de ítems en la vidriera pública.

| Campo | Tipo | Descripción |
|---|---|---|
| `id` | Number/String | Timestamp: `Date.now()` |
| `titulo` | String | Nombre comercial del producto |
| `categoria` | String | Rubro específico para filtrado |
| `precio` | String | Valor en ARS o `"Consultar"` |
| `etiqueta` | String | `'Nuevo'` \| `'Promo'` \| `''` |
| `imagenes` | Array de Strings | Hasta 4 URLs de Firebase Storage |
| `descripcionLarga` | String | Ficha técnica y notas comerciales |
| `caracteristicas` | Array de Strings | Viñetas de ventajas (Ej: `["Batería de larga duración"]`) |

#### Sub-estructura: `productoDestacado` (Objeto)
Es el **primer** producto de `productosDestacados`, copiado aparte por el editor al guardar. La grilla de la Cartilla de Proveedores lee solo este campo (si es `null`, el proveedor no aparece en la grilla).
- Tiene los mismos campos que un ítem de `productosDestacados` (`id`, `titulo`, `categoria`, `precio`, `etiqueta`, `imagenes`, `descripcionLarga`, `caracteristicas`)
- `zonaCobertura`: Array de Strings (copia de la zona de cobertura del proveedor, para el filtro de provincias)
- Es `null` cuando el proveedor no cargó ningún producto

### 17.2 Capacitaciones: `capacitaciones`, `inscripciones` y `notificaciones`
- La colección real se llama **`capacitaciones`** (antes figuraba acá como `cursos`, que no existe en el código). La usan `Capacitaciones.jsx` y `admin/GestionCapacitaciones.jsx`. Campos sin revisar.
- `inscripciones`: inscripciones a capacitaciones (`Capacitaciones.jsx`, `api/enviar-mail.js`). Campos sin revisar.
- `notificaciones`: id automático; solo la escriben las capacitaciones y **ninguna pantalla la muestra** (`NotificationBox.jsx` no está puesto en ningún lado). Campos que se escriben: `tipo` (`'nueva_inscripcion'`, `'capacitacion'`, `'curso_aprobado'`, `'curso_rechazado'`), `userId`, `rolDestino` (Array de Strings), `texto`, `fecha` (Timestamp).

### 17.3 Publicaciones científicas: `papers`
La usan `Papers.jsx`, `editor-profesional.jsx` y `perfil-profesional.jsx` (cada paper tiene `autorId`). Campos sin revisar.

### 17.4 Colecciones que no existen o nadie usa
- `cursos`: no existe; es `capacitaciones`.
- `transacciones`: el código no la usa (era el historial de pagos de Mercado Pago planeado en `plan-pagos.md`).
- `lista_espera`, `comentarios`, `banners`: solo figuran en `firestore.rules`. La lista de espera real va en `reportes` y el banner en `settings/globales`.

---

## Nombres que cambian entre colecciones (no renombrar: está así en los datos)
- El puesto se llama `rol` en `ofertasEmpleo`, `puesto` (código) en `profesionalesDisponibles` y `puesto` (texto) en `postulaciones`.
- Fechas: `createdAt`, `publicadaEn`, `actualizadaEn` (Bolsa), `creadaEn` (postulaciones, redes), `actualizadoEn` (accesos, dispositivos), `fecha` (reportes, medición), `ultimaEdicion` (clínicas), `fechaCreacion` (alumnos). Algunas son Timestamp y otras texto ISO: fijate el tipo en cada tabla.
- `usuarios.nombre` cambia según el rol (ver sección 4).

---

## Reglas generales de almacenamiento

> ⚠️ **Imágenes:** Siempre usar URLs de **Firebase Storage**. Nunca almacenar Base64 directamente en Firestore (genera documentos pesados y rompe la performance).

> ⚠️ **Contraseñas:** No se guardan contraseñas en Firestore. La autenticación se maneja 100% a través de Firebase Auth. Los campos `cuentaPassword` que quedan son restos del simulador MVP (ver secciones 1, 2 y 17.1).

> ⚠️ **Datos privados:** Lo que no es público (mail de acceso, WhatsApp «Solo colegas» o «Nadie», contacto de la Bolsa) va en `usuarios` o en las subcolecciones `privado`, nunca en un perfil de lectura pública.
