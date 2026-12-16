import '@fontsource/barlow-condensed/latin-500.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import '@fontsource/barlow-condensed/latin-800.css'
import '@fontsource/barlow-condensed/latin-900.css'
import '@fontsource/dm-sans/latin-400.css'
import '@fontsource/dm-sans/latin-500.css'
import '@fontsource/dm-sans/latin-600.css'
import '@fontsource/dm-sans/latin-700.css'
import '@fontsource/dm-sans/latin-800.css'
import '@fontsource/jersey-10/latin-400.css'
import '@fontsource/silkscreen/latin-400.css'
import React from 'react'
import { createRoot } from 'react-dom/client'
import Experience from './Experience.jsx'
import './styles.css'
import './interface.css'
import './blocks.css'
import {installOffline} from './offline.js'
import {subscribePreferences} from './preferences.js'
import {preferenceClasses} from './PlayerOptions.jsx'
preferenceClasses()
subscribePreferences(preferenceClasses)
installOffline()

createRoot(document.getElementById('root')).render(<Experience />)
