# ChecoBarber · Barbería y tienda

Aplicación web para una barbería: tienda de productos para cabello y barba, agenda de citas y panel de administración.

**Demo:** `https://mi-checo-barber.vercel.app` · **API:** `https://checobarber-api.onrender.com/health`

## Funciones

- Catálogo por categorías, ficha de producto, carrito y checkout
- Pagos con Mercado Pago y PayPal (modo de pruebas); en el panel, cobro en efectivo y con terminal
- Citas, con sincronización opcional con Google Calendar
- Panel de administración: productos, categorías, usuarios, pedidos, pagos, citas, facturas y estadísticas
- Facturación **demo**: genera el XML, pero no lo timbra
- PWA instalable con Service Worker y página sin conexión
- Interfaz en español e inglés

## Tecnologías

| Parte | Tecnologías |
| :--- | :--- |
| Front | Astro (SSR), React, Tailwind CSS, Zustand, `@vite-pwa/astro` |
| Back | Node.js, Express, Apollo Server (GraphQL y suscripciones), REST para pagos |
| Datos | PostgreSQL, MongoDB |
| Servicios | Cloudinary, Resend, Google Calendar |
| Despliegue | Vercel (front), Render (back), Neon y MongoDB Atlas |

## Estructura

```text
├── front/
│   ├── public/          # iconos, sw.js, offline.html
│   └── src/
│       ├── pages/       # rutas
│       ├── presentation/    # componentes y vistas
│       ├── application/     # casos de uso y puertos
│       ├── domain/          # entidades
│       └── infrastructure/  # GraphQL, sesión, pagos, imágenes
├── back/
│   ├── src/             # servidor, resolvers, pagos, facturación
│   └── schema.sql       # esquema y datos de ejemplo
└── render.yaml
```

## Instalación local

Requisitos: Node.js 22.12 o superior, PostgreSQL, MongoDB y una cuenta de Cloudinary.

1. Clona el repositorio:
   ```sh
   git clone https://github.com/snowsnow1724/Mi-Checo-Barber.git
   cd Mi-Checo-Barber
   ```
2. Crea una base de datos vacía y ejecuta `back/schema.sql` una sola vez.
3. Copia `back/.env.example` a `back/.env` y `front/.env.example` a `front/.env`, y completa los valores.
4. Levanta el back:
   ```sh
   cd back
   npm install
   npm run dev
   ```
5. En otra terminal, levanta el front:
   ```sh
   cd front
   npm install
   npm run dev
   ```

Front en `http://localhost:4321`, API en `http://localhost:4000`.

Para probar la PWA, usa un build desplegado o genera uno con `npm run build`.

## Despliegue

- **Back (Render):** directorio `back`, build `npm install`, inicio `npm start`, health check `/health`. `render.yaml` es opcional.
- **Front (Vercel):** directorio raíz `front`, con las variables de `front/.env.example`.
- En producción, define `FRONT_URL` y `PUBLIC_API_URL` en el back, y `GRAPHQL_URL` y `PUBLIC_GRAPHQL_WS_URL` en el front.

En el plan gratuito de Render, la primera petición tras un rato de inactividad puede tardar.
