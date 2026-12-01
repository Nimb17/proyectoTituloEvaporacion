<div align="center">

# 💧 Evaporación · Embalse Santa Juana

**Prototipo web que estima a diario la evaporación del Embalse Santa Juana (cuenca del río Huasco, Atacama) y conserva un registro histórico trazable.**

![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-PostgreSQL%20%C2%B7%20Edge%20Functions-3FCF8E?logo=supabase&logoColor=white)
![Sentinel-2](https://img.shields.io/badge/Sentinel--2-L2A-0B6E79)

<img src="docs/img/panel.jpg" alt="Panel principal con evaporación, pérdida volumétrica, cota y superficie del día" width="860">

</div>

---

## Índice

- [¿Qué hace?](#qué-hace)
- [Pantallas](#pantallas)
- [Cómo se calcula](#cómo-se-calcula)
- [Reglas de calidad](#reglas-de-calidad)
- [Arquitectura](#arquitectura)
- [Estructura del repositorio](#estructura-del-repositorio)
- [Puesta en marcha local](#puesta-en-marcha-local)
- [Pruebas](#pruebas)
- [Alcance y avisos](#alcance-y-avisos)

## ¿Qué hace?

La DGA publica la meteorología y la cota del embalse, pero esas series están dispersas y no se conserva una estimación histórica de la evaporación. Este prototipo:

1. **Descarga todos los días** las observaciones meteorológicas y de cota desde DGASAT.
2. **Valida** cada variable (rangos físicos, unidades, consistencia) y marca el día como evaluable o no, con su motivo.
3. **Estima la evaporación** con Priestley–Taylor y la convierte en **volumen perdido** usando la curva cota–superficie de la batimetría.
4. **Guarda todo con trazabilidad**: versión del modelo, ejecución, fecha de descarga e insumos usados.
5. **Publica** paneles de consulta, el histórico con exportación CSV, la calidad de los datos y una referencia visual semanal de Sentinel-2.

## Pantallas

| Panel | Histórico |
|:---:|:---:|
| <img src="docs/img/panel.jpg" alt="Panel" width="420"> | <img src="docs/img/historico.jpg" alt="Histórico" width="420"> |
| Evaporación, volumen, cota y superficie del día; últimos 90 días y ejecuciones del pipeline. | Serie diaria, semanal o mensual, cobertura, curva acumulada y exportación CSV. |
| **Calidad de datos** | **Satélite** |
| <img src="docs/img/calidad.jpg" alt="Calidad de datos" width="420"> | <img src="docs/img/satelite.jpg" alt="Satélite" width="420"> |
| Matriz diaria de cobertura, brechas y salud de las fuentes. | Comparador A/B (deslizar, lado a lado, fundido), línea de tiempo semanal y atajos. |

## Cómo se calcula

**Evaporación diaria (Priestley–Taylor)**

$$E = \alpha \cdot \frac{\Delta}{\Delta + \gamma} \cdot \frac{R_n - G}{\lambda}$$

| Parámetro | Valor (modelo `PT-1.0`) |
|---|---|
| α | 1,26 |
| Albedo del agua | 0,08 |
| Flujo de calor G | 0 |
| Calor latente λ | 2,45 MJ/kg |
| Radiación neta Rₙ | FAO-56 (ec. 17, 21–24, 37–39) |
| Latitud / altitud del sitio | −28,67° / 560 m |

**Volumen evaporado**

$$V_d = \frac{E_d}{1000} \cdot A(H_d) \qquad [\text{m}^3/\text{día}]$$

- `A(H)` sale de la curva cota–superficie de la batimetría de la Junta de Vigilancia del Río Huasco (JVRH), tabulada cada 0,1 m.
- La curva solo es válida entre **622,0 y 653,4 m s.n.m.** Fuera de ese rango **no se extrapola**: el día queda como no evaluable.

**Fuentes de datos**

| Fuente | Uso |
|---|---|
| DGA · estación `03820004-6` | Radiación, temperatura, humedad relativa y presión |
| DGA · estación `03820005-4` | Cota del embalse |
| Batimetría JVRH | Curva cota–superficie `A(H)` |
| Sentinel-2 L2A · Microsoft Planetary Computer | Solo referencia visual; **nunca** entra en el cálculo |

## Reglas de calidad

- 📅 **Días civiles** en `America/Santiago`. El día en curso se excluye hasta que esté completo.
- 🚫 **Sin imputación**: un dato faltante queda vacío y el día es *no evaluable*. Nunca se rellena con cero ni se interpola.
- 🔎 **Validación física**: rangos de radiación, temperatura, humedad y presión; Tmín ≤ Tmáx y HRmín ≤ HRmáx.
- 📝 **Motivo explícito** en cada día no evaluable (por ejemplo, "Falta radiación solar" o "Cota fuera de la curva A(H)").
- 📊 **Regla del 90 %**: un acumulado semanal o mensual solo se publica como válido si al menos el 90 % de sus días fueron evaluados. Si no, se muestra como *cobertura insuficiente*.
- ☁️ **Sentinel-2**: se guarda una escena por semana ISO, la más despejada. Es apta si la nubosidad sobre el embalse (capa SCL) es ≤ 20 % y cubre ≥ 90 % del espejo.

## Arquitectura

Un día del pipeline, de la estación DGA al navegador: ingesta, cálculo, escena satelital semanal y consulta.

<p align="center">
  <img src="docs/arquitectura/stack-diagram.gif" alt="Animación del pipeline: pg_cron dispara las Edge Functions, los datos de DGASAT se validan y guardan en PostgreSQL, compute-daily calcula la evaporación, sentinel-sync guarda la mejor escena en Storage y Next.js sirve el panel al usuario" width="960">
</p>

<p align="center"><sub>Versión interactiva (play, pausa, velocidad y etapas): descarga <a href="docs/arquitectura/stack-diagram.html"><code>docs/arquitectura/stack-diagram.html</code></a> y ábrelo en el navegador.</sub></p>

<details>
<summary><b>Diagrama estático</b> (PNG claro y oscuro)</summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/arquitectura/stack-diagram-dark.png">
  <img src="docs/arquitectura/stack-diagram.png" alt="Diagrama de arquitectura: fuentes externas, Supabase (pg_cron, Edge Functions, PostgreSQL, Storage) y Next.js" width="960">
</picture>

</details>

<details>
<summary><b>Diagrama en texto</b> (Mermaid)</summary>

```mermaid
flowchart LR
    subgraph Fuentes
        DGA[(DGASAT<br/>meteo + cota)]
        MPC[(Planetary Computer<br/>Sentinel-2 L2A)]
    end

    subgraph Supabase
        CRON[pg_cron]
        ING[Edge Function<br/>ingest-dga]
        CMP[Edge Function<br/>compute-daily]
        SEN[Edge Function<br/>sentinel-sync]
        DB[(PostgreSQL<br/>observaciones · estimaciones<br/>bitácora de ejecuciones)]
        ST[(Storage<br/>imágenes)]
    end

    WEB[Next.js<br/>Panel · Histórico · Calidad · Satélite]

    CRON --> ING & CMP & SEN
    DGA --> ING --> DB
    DB --> CMP --> DB
    MPC --> SEN --> ST & DB
    DB --> WEB
    ST --> WEB
```

</details>

**Tareas programadas** (hora UTC):

| Tarea | Horario | Qué hace |
|---|---|---|
| `ingest-dga-meteo` | todos los días 09:30 | Descarga los últimos 7 días de meteorología |
| `ingest-dga-elevation` | todos los días 09:45 | Descarga los últimos 7 días de cota |
| `compute-daily` | todos los días 10:15 | Recalcula la evaporación de los últimos 7 días |
| `sentinel-sync` | lunes 11:30 | Busca la mejor escena de los últimos 8 días |

Todas las escrituras son *upserts*, así que repetir una ejecución no duplica datos. Cada corrida queda registrada en `pipeline_runs`.

**Seguridad**: lectura pública con RLS y sin cuentas de usuario. Las escrituras las hacen solo las Edge Functions, que se autentican con un secreto guardado en Supabase Vault.

## Estructura del repositorio

```
src/
├── app/                 # Rutas: / · /historico · /calidad · /satelite · /api/*
├── components/          # UI: panel, histórico, calidad, satélite, gráficos
└── lib/                 # Acceso a datos, agregación (regla 90 %), formato
supabase/
├── migrations/          # Esquema, vistas, curva A(H), modelo y crons
└── functions/
    ├── ingest-dga/      # Descarga y validación desde DGASAT
    ├── compute-daily/   # Priestley–Taylor + A(H) + volumen
    ├── sentinel-sync/   # Escena semanal Sentinel-2
    └── _shared/         # Fechas, HTTP y utilidades comunes
design/                  # Maquetas HTML originales
docs/arquitectura/       # Diagrama del stack: HTML interactivo, GIF y PNG
docs/img/                # Capturas para este README
```

## Puesta en marcha local

**Requisitos:** Node.js 20 o superior y un proyecto de Supabase con las migraciones aplicadas.

1. Instala las dependencias:

   ```bash
   npm install
   ```

2. Crea `.env.local` en la raíz:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://<proyecto>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   SUPABASE_SECRET_KEY=sb_secret_...      # solo servidor
   INGEST_SECRET=...                      # el mismo valor guardado en Vault
   ```

3. Levanta el servidor de desarrollo:

   ```bash
   npm run dev
   ```

   y abre <http://localhost:3000>.

> [!NOTE]
> Los archivos `.env*` están en `.gitignore`. Nunca subas las claves al repositorio.

**Backend (Supabase CLI)**

```bash
npx supabase link --project-ref <proyecto>       # vincula el proyecto remoto
npx supabase db push                              # aplica las migraciones
npx supabase functions deploy ingest-dga
npx supabase functions deploy compute-daily
npx supabase functions deploy sentinel-sync
```

Antes de que corran los crons, crea en Vault el secreto `ingest_secret` (con el mismo valor que `INGEST_SECRET`).

Para cargar historia antigua, cada Edge Function acepta un rango `{"from": "AAAA-MM-DD", "to": "AAAA-MM-DD"}`: hasta 400 días para la ingesta y el cálculo, y hasta 70 para Sentinel.

## Pruebas

```bash
npm test         # Regla del 90 %, agregación, tendencias y estados del pipeline
npm run lint
```

Las Edge Functions tienen pruebas en Deno (cálculo Priestley–Taylor contra días de referencia, `A(H)` sin extrapolación, parseo DGA y nubosidad SCL):

```bash
(cd supabase/functions/compute-daily && deno test)   # 5 pruebas
(cd supabase/functions/ingest-dga    && deno test)   # 8 pruebas
(cd supabase/functions/sentinel-sync && deno test)   # 3 pruebas
```

Cada función tiene su propio `deno.json`, así que las pruebas se ejecutan dentro de su carpeta.

## Alcance y avisos

> [!IMPORTANT]
> Las estimaciones son **experimentales y no oficiales**. No reemplazan mediciones directas ni sirven por sí solas para operar el embalse. La DGA y la Junta de Vigilancia son fuentes de datos y no avalan los resultados de este prototipo.

- Las imágenes Sentinel-2 son solo una referencia visual. La superficie siempre se obtiene de la cota y la curva de la Junta, nunca de la imagen.
- Fuera de alcance: pronóstico de evaporación, control de compuertas, balance hídrico operativo y cuentas de usuario.

---

<div align="center">
<sub>Proyecto de título · Ingeniería en Computación e Informática · Universidad Gabriela Mistral · 2026</sub><br>
<sub>Contiene datos modificados de Copernicus Sentinel (2025–2026) · Contorno del embalse © OpenStreetMap</sub>
</div>
