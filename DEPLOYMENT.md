# Publicar en GitHub Pages

Este proyecto se publica con **GitHub Actions**.

## Requisitos

1. Tener el repo en `master`.
2. Tener activado **Pages** en GitHub.
3. Tener el workflow `.github/workflows/static.yml` en el repo.

## Publicación

1. Haz `git push` a `master`.
2. Abre la pestaña **Actions** en GitHub.
3. Espera a que termine el workflow **Deploy static content to Pages**.
4. Abre **Settings > Pages** y confirma:
   - **Source**: `GitHub Actions`
5. Cuando termine, GitHub mostrará la URL pública del sitio.

## URL esperada

Normalmente queda en:

`https://festix.github.io/3D-calculadora-de-costo/`

## Si se rompe

- Revisa que el workflow esté corriendo sin errores.
- Revisa que Pages esté configurado en **GitHub Actions** y no en una rama.
- Verifica que `index.html`, `style.css` y `app.js` usen rutas relativas.
- Si el despliegue quedó atascado, vuelve a hacer `push` o usa **Run workflow** desde Actions.
- Si ves `Deployment failed, try again later`, normalmente es un fallo temporal de GitHub Pages.
