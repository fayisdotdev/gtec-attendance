git init
git add README.md
git commit -m "first commit"
git branch -M main
git remote add origin https://github.com/fayisdotdev/gtec-attendance.git
git branch -M main
git push -u origin main

package.json

"name": "trythrifty",
"homepage": "https://fayisdotdev.github.io/trythrifty",
"private": true,
"version": "1.0.0",
"type": "module",
"scripts": {
"dev": "vite",
"build": "vite build",
"preview": "vite preview",
"predeploy": "npm run build",
"deploy": "gh-pages -d dist"
},

vite

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
plugins: [react()],
base: '/trythrifty/',
})
