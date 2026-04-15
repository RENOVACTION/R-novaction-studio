Pour creer le raccourci de demarrage avec l'icone personnalisee :

Pour forcer l'ouverture de la version web plutot que la version locale :

1. Ouvrir le fichier launcher\web-app-url.txt
2. Remplacer son contenu par l'URL exacte de votre application web
3. Relancer le raccourci ou start-software.bat

Tant que ce fichier contient une URL, le lanceur ouvrira toujours la version web et n'ouvrira plus le frontend local.

1. Ouvrir PowerShell
2. Aller dans le dossier "launcher"
3. Executer :
   powershell -ExecutionPolicy Bypass -File create-shortcut.ps1

Le fichier "Lancer DesIAgn Renovaction Prévost.lnk" sera genere dans ce dossier.
Il pointera vers "start-software.bat" et utilisera l'icone "DesIAgnRenovactionPrevost.ico".

Vous pouvez ensuite deplacer le raccourci sur le bureau.

Si vous remplacez le fichier "DesIAgnRenovactionPrevost.ico" par votre vraie icone :
- gardez exactement le meme nom de fichier
- relancez : powershell -ExecutionPolicy Bypass -File create-shortcut.ps1

Le raccourci reste compatible avec Windows 10 et Windows 11.