# Castillos por Turnos

Juego de castillos por turnos para dos jugadores (humano contra humano o contra la IA), en el
navegador y sin dependencias ni compilación. Especificación y diseño en
`specs/001-juego-castillos-turnos/`.

## Cómo ejecutarlo

Los módulos nativos no se cargan desde `file://`, así que hace falta un servidor estático local.
Con `uv` instalado, desde esta carpeta:

```powershell
uv run python -m http.server 8080
```

Después abre:

| Dirección | Qué es |
|-----------|--------|
| `http://localhost:8080/` | el juego |
| `http://localhost:8080/tests/runner.html` | pruebas automáticas del núcleo de reglas y de la IA |
| `http://localhost:8080/tools/sim.html` | simulador IA contra IA para equilibrar las fórmulas |

## Estructura

- `src/rules/` núcleo de reglas puro (sin DOM). **Todas las cifras de reglas están en `params.js`.**
- `src/ai/` IA rival y perfil del jugador.
- `src/ui/` pantallas, animaciones, sonido y tutorial.
- `tests/` pruebas del núcleo y de la IA. Para añadir un archivo, añádelo a `tests/manifest.js`.
- `tools/sim.html` simulador de partidas.
- `assets/` ilustraciones SVG y estilos.

## Datos guardados

Todo se guarda en el navegador (`localStorage`, claves `jct.*`): perfil de estrategia, historial,
logros y ajustes. Se pueden borrar desde Ajustes → «Borrar datos guardados».

## Novedades de la v0.1

- **Repetición fiable**: reconstruye cualquier partida terminada sin errores.
- **Comida clara**: el mercado muestra la comida exacta que recibes y cuántos turnos alimenta.
- **Equilibrio**: arcos al doble de precio, arqueros que casi no matan soldados, reconstrucción a mitad de precio
  y asesinos mucho menos exitosos cuando el rival tiene muchos guardias.
- **Sin topes de unidades**: sin máximo de catapultas ni de arqueros. Cada catapulta cuesta un 10 % más del
  precio de mercado por cada una que ya tienes. Los disparos y bombardeos pueden matar guardias, asesinos y
  catapultas enemigas con pequeña probabilidad.
- **Cuatro reyes**: Tesorero (+10 % de oro), Sabio (el asesino enemigo mata más guardias pero muere más),
  Arquero (+5 % de bajas de arqueros) y Asediador (+5 % de daño de catapultas).
- **21 logros** y un progreso que se guarda en el navegador (`jct.progress.v1`).
