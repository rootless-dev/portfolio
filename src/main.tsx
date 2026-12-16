import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { pageShown, runLoadingScreen } from './loading/screen'
import { preloadSceneFiles, releaseSceneFiles } from './loading/sceneFiles'

// The 3D scene's files are the bulk of the page: start them first.
preloadSceneFiles()
runLoadingScreen()
pageShown.then(releaseSceneFiles)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
