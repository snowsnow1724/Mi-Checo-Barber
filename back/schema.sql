-- ============================================================
-- ChecoBarber · Esquema único de PostgreSQL (reemplaza db.sql + migraciones 001 y 002)
-- Ejecutar UNA sola vez sobre una base vacía (por ejemplo, en el SQL Editor de Neon).
-- ============================================================

-- Permite generar hashes bcrypt dentro de la base para los usuarios demo
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE usuario (
  id          SERIAL PRIMARY KEY,
  nombre      VARCHAR(255) NOT NULL,
  telefono    VARCHAR(10)  NOT NULL,
  correo      VARCHAR(128) NOT NULL UNIQUE,
  contrasena  TEXT         NOT NULL,
  rol         VARCHAR(10)  NOT NULL DEFAULT 'cliente'
              CHECK (rol IN ('cliente', 'admin'))
);

CREATE TABLE categoria (
  id          SERIAL PRIMARY KEY,
  nombre      VARCHAR(255) NOT NULL,
  descripcion TEXT
);

CREATE TABLE producto (
  id            SERIAL       PRIMARY KEY,
  nombre        VARCHAR(255) NOT NULL,
  descripcion   TEXT,
  precio        FLOAT        NOT NULL,
  stock         INT          NOT NULL DEFAULT 0,
  categoria_id  INT          NOT NULL,
  imagen        TEXT,
  FOREIGN KEY (categoria_id) REFERENCES categoria(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Pedido con los campos de pago de la migración 001 ya incorporados
CREATE TABLE pedido (
  id              SERIAL PRIMARY KEY,
  fecha           DATE  NOT NULL,
  total           FLOAT NOT NULL DEFAULT 0,
  estado          VARCHAR(10) NOT NULL DEFAULT 'pendiente'
                  CHECK (estado IN ('pendiente', 'en_proceso', 'realizado')),
  cliente_id      INT   NOT NULL,
  tipo_entrega    VARCHAR(10) NOT NULL DEFAULT 'envio'
                  CHECK (tipo_entrega IN ('envio', 'recoger')),
  direccion       TEXT,
  metodo_pago     VARCHAR(12) NOT NULL DEFAULT 'efectivo'
                  CHECK (metodo_pago IN ('mercadopago', 'link', 'paypal', 'terminal', 'efectivo')),
  estado_pago     VARCHAR(12) NOT NULL DEFAULT 'pendiente'
                  CHECK (estado_pago IN ('pendiente', 'aprobado', 'rechazado', 'cancelado', 'reembolsado')),
  referencia      VARCHAR(64) NOT NULL UNIQUE,
  proveedor_pago  VARCHAR(20),
  pago_externo_id TEXT,
  url_pago        TEXT,
  pagado_en       TIMESTAMPTZ,
  FOREIGN KEY (cliente_id) REFERENCES usuario(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE detalle_pedido (
  id              SERIAL PRIMARY KEY,
  cantidad        INT   NOT NULL,
  precio_unitario FLOAT NOT NULL,
  pedido_id       INT   NOT NULL,
  producto_id     INT   NOT NULL,
  FOREIGN KEY (pedido_id) REFERENCES pedido(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  FOREIGN KEY (producto_id) REFERENCES producto(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Bitácora de pagos (migración 001)
CREATE TABLE pago_evento (
  id         SERIAL PRIMARY KEY,
  pedido_id  INT         NOT NULL REFERENCES pedido(id) ON DELETE CASCADE,
  proveedor  VARCHAR(20) NOT NULL,
  evento     VARCHAR(60) NOT NULL,
  estado     VARCHAR(30),
  detalle    JSONB,
  creado_en  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX pago_evento_pedido_idx ON pago_evento (pedido_id);

CREATE TABLE servicio (
  id          SERIAL       PRIMARY KEY,
  nombre      VARCHAR(255) NOT NULL,
  descripcion TEXT,
  precio      FLOAT        NOT NULL,
  duracion    VARCHAR(128) NOT NULL
);

-- Cita con google_event_id y horario único (migración 002)
CREATE TABLE cita (
  id              SERIAL PRIMARY KEY,
  fecha           DATE  NOT NULL,
  hora            TIME  NOT NULL,
  estado          VARCHAR(10) NOT NULL DEFAULT 'pendiente'
                  CHECK (estado IN ('pendiente', 'completada', 'cancelada')),
  precio          FLOAT NOT NULL,
  cliente_id      INT   NOT NULL,
  servicio_id     INT   NOT NULL,
  google_event_id TEXT,
  FOREIGN KEY (cliente_id) REFERENCES usuario(id)
    ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY (servicio_id) REFERENCES servicio(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
);
-- Un solo barbero: no puede haber dos citas activas a la misma hora
CREATE UNIQUE INDEX cita_horario_unico ON cita (fecha, hora) WHERE estado <> 'cancelada';

-- ------------------------------------------------------------
-- Facturación (NO existía en db.sql ni en las migraciones).
-- Reconstruida a partir de las consultas de src/facturacion y src/payments/routes.js
-- ------------------------------------------------------------
CREATE TABLE datos_fiscales (
  id             SERIAL PRIMARY KEY,
  usuario_id     INT          NOT NULL UNIQUE REFERENCES usuario(id) ON DELETE CASCADE,
  rfc            VARCHAR(13)  NOT NULL,
  razon_social   TEXT         NOT NULL,
  regimen_fiscal VARCHAR(3)   NOT NULL,
  codigo_postal  VARCHAR(5)   NOT NULL,
  uso_cfdi       VARCHAR(3)   NOT NULL DEFAULT 'G03'
);

CREATE TABLE factura (
  id              SERIAL PRIMARY KEY,
  pedido_id       INT         NOT NULL UNIQUE REFERENCES pedido(id) ON DELETE CASCADE,
  serie           VARCHAR(10) NOT NULL,
  folio           VARCHAR(20) NOT NULL,
  receptor        JSONB,
  correo_destino  TEXT,
  xml             TEXT,
  estado          VARCHAR(12) NOT NULL DEFAULT 'generando'
                  CHECK (estado IN ('generando', 'generada', 'enviada', 'error')),
  error           TEXT,
  enviada_en      TIMESTAMPTZ,
  creada_en       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- Datos demo. Las contraseñas se guardan YA con hash bcrypt (no hace falta correr hash-passwords).
--   admin@demo.com    / admin123
--   cliente1@demo.com / cliente123
--   cliente2@demo.com / cliente123
-- ------------------------------------------------------------
INSERT INTO usuario (nombre, telefono, correo, contrasena, rol) VALUES
  ('Admin Demo',  '3312345678', 'admin@demo.com',    crypt('admin123',   gen_salt('bf', 12)), 'admin'),
  ('Cliente Uno', '3387654321', 'cliente1@demo.com', crypt('cliente123', gen_salt('bf', 12)), 'cliente'),
  ('Cliente Dos', '3311122334', 'cliente2@demo.com', crypt('cliente123', gen_salt('bf', 12)), 'cliente');

INSERT INTO categoria (nombre, descripcion) VALUES
  ('Cuidado de barba',  'Aceites, balsamos y cera para barba'),
  ('Cuidado de cabello','Shampoos, pomadas y tratamientos'),
  ('Accesorios',        'Peines, tijeras y navajas');

INSERT INTO producto (nombre, descripcion, precio, stock, categoria_id, imagen) VALUES
  ('Aceite para barba premium', 'Hidrata y suaviza la barba',      189.00, 40, 1, 'aceite-barba.jpg'),
  ('Cera moldeadora',           'Fijacion fuerte sin brillo',      149.00, 60, 1, 'cera.jpg'),
  ('Shampoo anticaida',         'Formula fortalecedora',           179.00, 35, 2, 'shampoo.jpg'),
  ('Pomada mate',               'Acabado natural todo el dia',     159.00, 50, 2, 'pomada.jpg'),
  ('Peine de madera',           'Peine artesanal antiestatico',     99.00, 80, 3, 'peine.jpg'),
  ('Navaja clasica',            'Navaja de barbero acero inox',    349.00, 20, 3, 'navaja.jpg');

INSERT INTO servicio (nombre, descripcion, precio, duracion) VALUES
  ('Corte de cabello', 'Corte clasico o a la moda', 150.00, '30 min'),
  ('Arreglo de barba', 'Perfilado y afeitado',      120.00, '25 min'),
  ('Corte + barba',    'Paquete completo',          240.00, '50 min');