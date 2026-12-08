# Interfaz pública

El sitio institucional (inicio, carreras, admisión, instituto, contacto y
legal) es una **app Next.js independiente** (`frontend-public`) que comparte el
sistema de tema con el panel interno.

Se despliega en su propio subdominio (`www.dominio.com`), separado del portal
privado (`app.dominio.com`).

## Rutas

| Ruta | Contenido |
| --- | --- |
| `/` | Inicio: carrusel, valores, carreras, metodología y ubicación |
| `/carreras` | Catálogo de carreras |
| `/carreras/:id` | Detalle de una carrera y su plan de estudio |
| `/admision` | Proceso de admisión, requisitos y costos |
| `/admision/pre-registro` | Formulario de pre-registro |
| `/instituto` | Historia y datos de la institución |
| `/contacto` | Datos de contacto y ubicación |
| `/legal/politica-privacidad` | Política de privacidad |

> El inicio de sesión (`/acceder`) **no** vive en esta app: está en el portal
> privado. El botón "Acceder" del sitio público enlaza a
> `NEXT_PUBLIC_URL_PANEL` + `/acceder`.

## Datos

La app pública consume solo endpoints sin autenticación mediante `apiPublica`
(`src/libreria/api.ts`): carreras, admisión y configuración institucional.
No mantiene estado de sesión ni guarda tokens.

## Tema

- El encabezado del sitio tiene el selector con **Claro**, **Oscuro** y
  **Sistema**, al igual que el panel interno.
- En pantallas pequeñas el selector aparece junto al botón de menú, porque la
  navegación completa se oculta por debajo de `lg`.
- La preferencia se guarda en el equipo bajo la clave `sitbt-tema`. Como la
  app pública y el panel se despliegan en dominios distintos, la preferencia
  **no se comparte automáticamente** entre ambos: se guarda por origen.
- El color principal del sistema es siempre **cian**.

## Colores

Las páginas públicas se construyen con las variables del tema
(`bg-background`, `bg-card`, `bg-muted`, `text-foreground`,
`text-muted-foreground`, `border-border`), por lo que respetan el modo claro y
el modo oscuro. Antes se usaba una paleta oscura fija (`dark-800`, `dark-700`,
`text-gray-300`), que se eliminó.

## Componentes compartidos

Duplicados en ambas apps (`frontend-public` y `frontend-panel`):

- `SelectorTema`: selector Claro / Oscuro / Sistema, con variante `panel` y
  variante `publico`.
- `AvatarUsuario`: avatar genérico del usuario, idéntico en el encabezado y en
  el pie de las barras laterales (solo en el panel).
- `src/tema/proveedor-tema.tsx`, `src/app/globales.css`,
  `tailwind.config.ts` y `src/libreria/utilidades.ts`.

Al modificar cualquiera de ellos, replica el cambio en la otra app.

## Logo

- El logo de la institución se muestra a 36 px en el encabezado público y a
  32 px en el pie de la página y en las barras laterales del sistema.
- La imagen se recorta con `object-contain` para que no se deforme.
