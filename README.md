# Fiado_Frontend (Next.js Static Export para GitHub Pages)

Frontend de **Fiado – créditos barriales** (Next.js 14 + Tailwind CSS), configurado con exportación estática (`output: 'export'`) y `basePath: '/Fiado_Frontend'` para ejecutarse en **GitHub Pages** conectado a `Fiado_Backend` en **Render**.

## Publicación en GitHub Pages
El sitio se publica desde la rama **`gh-pages`** en:
`https://DiegoA-TorresA.github.io/Fiado_Frontend/`

Cuando tengas la URL definitiva de tu backend en Render (por ejemplo `https://fiado-backend.onrender.com/api`), puedes recompilar y republicar con un solo comando desde PowerShell:

```powershell
.\scripts\publish-pages.ps1 -ApiUrl "https://<tu-backend>.onrender.com/api"
```

*(También se incluye una plantilla opcional de GitHub Actions en `docs/github-pages-workflow.yml` por si deseas habilitar despliegue automático con `gh auth refresh -s workflow`.)*

## Desarrollo local
1. Copia `.env.local.example` a `.env.local` (con `NEXT_PUBLIC_API=http://localhost:4000/api` y `NEXT_PUBLIC_BASE_PATH=`).
2. Ejecuta `npm install` y `npm run dev`.
3. Abre http://localhost:3000/login.
