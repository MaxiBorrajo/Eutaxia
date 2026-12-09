# Eutaxia — Guía de diseño

Documento de referencia para cualquiera que escriba UI en `frontend/`. No es una guía de estilo aspiracional: son las reglas que mantienen la identidad estable cuando el código lo toca más de una persona.

Si algo no está acá, preguntá antes de inventar un token.

---

## Contexto

Eutaxia es una app de escritorio para desarrolladores que corre un modelo de IA local. El usuario la deja abierta durante horas, en pantalla completa, mientras trabaja en otra cosa. Eso determina casi todas las decisiones de abajo: densidad alta, fondo oscuro, color escaso.

**Dark-first, no dark-mode.** El modo oscuro es el producto. El tema claro existe porque los tokens de shadcn lo requieren, pero no es el caso de uso que optimizamos. `<html class="dark">` está fijo en `index.html`.

---

## 1. Color

### La regla

Nunca escribas una escala cruda de Tailwind. Ni `bg-zinc-900`, ni `text-amber-400`, ni `border-neutral-800`.

Todo color sale de un token semántico:

La base es neutra: el color aparece solo si informa algo.

| Color | Token | Uso |
|---|---|---|
| neutro | `background`, `card`, `foreground`, `muted-foreground`, `primary` | Botones secundarios, filtros, etiquetas de capacidad, tamaños |
| marca | `brand`, `brand-muted` | Botón de acción principal, logo, ítem o tab activa, filtro seleccionado, links, ejecución en curso |
| éxito | `success`, `success-muted` | Compatible con el hardware, ejecución correcta, evaluación aprobada |
| advertencia | `warning`, `warning-muted` | Entra justo, requiere atención |
| error | `destructive`, `destructive-muted` | No entra, falló, acciones destructivas |

Además:

- Badges de estado: fondo `*-muted` y texto del color pleno (`<Badge variant="success">`).
- Filtro seleccionado: `bg-brand-muted border-brand text-foreground` (`FilterChip`).
- Botón deshabilitado: contorno y texto `muted-foreground`, sin relleno (`ui/button`). La excepción es Send del chat, que deshabilitado queda rojo atenuado.
- Cards e inputs llevan borde (`border-border`, `border-input`).
- Tipos de nodo, archivo y resultado usan `chart-1` a `chart-5`; los documentos renderizados, `bg-paper`.

Si necesitás un color que ningún token cubre, el problema es el diseño, no el token. Traelo a discusión en vez de hardcodear un hex.

### La marca es roja, la interfaz es neutra

`--brand` se usa en:

- El logo y los detalles de identidad.
- Ítem activo del sidebar: barra de 2px e icono, sobre `bg-brand-muted` (`AppSidebar`).
- Tab activa: subrayado (`tab-underline`).
- Spinners (`LogoLoader`), barras de progreso (`ui/progress`) y flujos o agentes en ejecución.
- Nodo seleccionado y conexiones activas del constructor de flujos.
- Links (`<a href>` ya lo toma; para controles con aspecto de link, `link`), switches encendidos y selección de texto.

No se usa en botones secundarios, focus de inputs, gráficos ni estados de error. El botón de acción principal es rojo sólido (`bg-brand text-brand-foreground`, variante `default`); los secundarios son neutros y los destructivos, rojo suave. Como `primary` casi no se distingue del texto, un link necesita subrayado.

Los errores y las acciones destructivas siempre llevan icono o texto, porque el rojo se parece al de marca.

### Base neutra

Los neutros son grises apenas fríos. No mezcles escalas de Tailwind con los tokens.

---

## 2. Tipografía

Dos familias, tres tamaños. Más que eso es ruido.

### Familias

**Archivo** (`font-sans`) — todo el texto de interfaz y de conversación.
**Inter** (`font-sans`) — todo el texto de interfaz y de conversación.

**JetBrains Mono** (`font-mono`) — territorio de máquina. Esto no es decorativo: la fuente monoespaciada marca lo que el sistema ejecuta o identifica, no lo que dice.
La fuente monoespaciada (`font-mono`) recae en los defaults del sistema operativo (territorio de máquina). Esto marca lo que el sistema ejecuta o identifica.

Va en mono:
- Nombres de plugin (`FileSearchPlugin`)
- Comandos shell y su salida
- Rutas de archivo
- Estados de nodo, IDs, valores técnicos

No va en mono:
- Prosa, ni siquiera la del agente
- Labels de botones
- Mensajes de error dirigidos al usuario

### Los imports son específicos y no se tocan

Ambas familias se cargan self-hosted vía Fontsource, importadas al principio de `src/index.css`:
La familia se carga self-hosted vía Fontsource, importada al principio de `src/index.css`:

```css
@import "@fontsource-variable/archivo/standard.css";
@import "@fontsource-variable/jetbrains-mono/latin.css";
@import "@fontsource-variable/inter";
```

**`standard.css` en Archivo no es intercambiable por `wght.css`.** Fontsource publica los ejes por separado: `wght.css` trae solo peso, `standard.css` trae peso y ancho (`font-stretch: 62% 125%`). Si alguien lo cambia a `wght.css` para ahorrar unos KB, `text-display` deja de funcionar sin dar ningún error — simplemente se ve igual que el texto normal. Verificado sobre el paquete instalado.

**Nunca agregues una fuente por CDN de Google.** La app corre offline; un link externo la rompe sin red y filtra una request en cada arranque, lo cual contradice la premisa del producto.

Solo estas dos familias. Si el preset de shadcn arrastra una tercera (Geist, por ejemplo), sacala: `--font-sans` ya apunta a Archivo, así que sería peso muerto en el binario.
Solo esta familia. Si el preset de shadcn arrastra una tercera, sacala para mantener el binario final liviano.

### Escala

| Rol | Clase | Uso |
|---|---|---|
| Sistema | `text-xs font-mono` | Labels, nombres de plugin, timestamps |
| Cuerpo | `text-sm` | Mensajes del chat, texto general |
| Entrada | `text-base` | Solo el input del chat |
| Display | `text-display text-lg` | Wordmark, títulos de sección |

`text-sm` para el cuerpo es deliberado: la app es densa y 16px desperdicia altura vertical en una ventana de escritorio.

### El display

`text-display` está declarado como utility de Tailwind en `index.css`:

```css
@utility text-display {
  font-stretch: 118%;
  font-weight: 600;
  letter-spacing: -0.02em;
}
```

Usa el eje de ancho variable de Archivo. Es el único lugar donde la tipografía llama la atención sobre sí misma: se reserva para el wordmark y encabezados de sección, no para enfatizar dentro de un párrafo.

Está como `@utility` y no como clase suelta a propósito. Una clase fuera de capas gana contra las utilities de Tailwind por precedencia de cascade layers, así que `className="text-display font-normal"` ignoraría el `font-normal` sin explicación visible. Como utility, se comporta como cualquier otra y se puede sobrescribir.

---

## 3. Logo

Un fénix en bloques sobre una grilla de 8×8: ocho bloques neutros y dos pares rojos.

Reglas de uso:

- Se usa desde `@/components/Logo`. No copies el SVG a otro archivo.
- Los bloques neutros heredan `currentColor`; los rojos son siempre `fill-brand`.
- Animado, alterna entre el logo y su espejo cada 1,2 s. Con `prefers-reduced-motion` queda quieto.
- La animación se usa solo como indicador de carga (`LogoLoader`); el logo del chat nuevo queda quieto. No uses spinners de `lucide-react`.

El favicon y los íconos de la app en `public/` son el mismo dibujo con los colores hardcodeados (`#FAFAFA` y `#FF453A`) sobre `#0B0B0D`, porque ahí no hay tokens disponibles.

---

## 4. Componentes

### Dos carpetas, dos reglas

**`components/ui/`** — generado por el CLI de shadcn. No lo edites a mano salvo que estés seguro de que nunca vas a volver a correr `shadcn add` sobre ese archivo, porque lo pisa sin avisar. Si necesitás una variante nueva de un componente, envolvelo en uno propio.

**`features/<feature>/`** — nuestros componentes, agrupados por feature (`chats`, `executions`, `plugins`...):

```
features/chats/
├── api/            llamadas al backend
├── components/     Chat.tsx, ChatInput.tsx ...
├── hooks/          useChatSession.ts
├── ChatsContext.tsx
└── types.ts
```

PascalCase, uno por archivo, props tipadas explícitamente con una interfaz `ChatWindowProps`. Nada de `any`. Los componentes compartidos por varias features van en `components/`.

Los tipos de una feature van en su `types.ts`, no duplicados en cada componente. El tipo `Message` vive en `features/chats/types.ts`.

### Antes de instalar un componente nuevo

El binario final embebe `dist/` completo. Hoy son unos cientos de KB y arranca instantáneo; cada dependencia que no se usa lo empeora para quien descarga el instalador.

Preguntá antes de agregar. En particular, no instales `form`, `table`, `select` ni `command` mientras no haya formularios reales ni datos tabulares.

---

## 5. Estado y estructura

- Estado local con `useState`. No hay Redux ni Zustand: el chat es de sesión, no persiste nada en el sprint 1.
- Sin librería de formularios. El input del chat es el único "formulario" y se maneja a mano.
- Tests con Vitest + Testing Library.
- Sin CSS-in-JS en runtime. Todo Tailwind.

Cuando aparezca persistencia o estado compartido entre vistas, revisamos. No antes.

---

## 6. Piso de calidad

No son extras, son requisitos de cualquier componente que se mergea:

- **Foco visible por teclado.** No saques el `ring` de los componentes de shadcn.
- **`prefers-reduced-motion` respetado** en cualquier animación.
- **Estados vacíos que invitan a actuar**, no que informan que no hay nada. Un chat vacío sugiere qué preguntar.
- **Errores que dicen qué pasó y qué hacer.** No se disculpan, no son vagos. "El plugin no pudo leer la ruta" sirve; "Algo salió mal" no.
- **Voz activa en los controles.** El botón dice exactamente qué pasa al apretarlo. Un botón que dice "Ejecutar" produce un mensaje que dice "Ejecutado", no "Enviado".
- **Sentence case** en toda la interfaz. Ni Title Case ni MAYÚSCULAS.

---

## 7. Qué hacer cuando dudás

1. ¿El color existe como token? Si no, no lo uses.
2. ¿Es texto que el sistema ejecuta o identifica? Mono. ¿Es texto que alguien lee? Sans.
3. ¿Está en la lista de usos de `brand`? Puede llevarlo. Si no, no.
4. ¿Estás por instalar algo? Preguntá.

---

## Deuda conocida

- `standard.css` de Archivo incluye el subset vietnamita y las variantes itálicas, que no usamos. No existe un archivo que combine ambos ejes y solo latin, así que recortarlo requiere declarar el `@font-face` a mano. Son unos 13KB: se hace cuando se pula el instalador, no antes.