const fs=require('node:fs')
let ts
try {ts=require('typescript')} catch {ts=require('/Applications/Visual Studio Code.app/Contents/Resources/app/extensions/node_modules/typescript/lib/typescript.js')}
fs.mkdirSync('dist',{recursive:true})
for(const [name,files] of Object.entries({
 background:['modules/bilibili/subtitle','modules/detector/llm','modules/detector/audio','modules/storage/cloud','modules/storage/cache','entrypoints/background'],
 content:['modules/player/controller','modules/player/markers','modules/bilibili/audio','entrypoints/content'],
 popup:['entrypoints/popup/index']
})){
 const program=ts.createProgram(['types/common.ts',...files.map(f=>f+'.ts')],{
 target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.None,outFile:'dist/'+name+'.js',strict:true,skipLibCheck:true,types:[],ignoreDeprecations:ts.version.startsWith('6.')?'6.0':'5.0'})
 const errors=ts.getPreEmitDiagnostics(program)
 if(errors.length) throw Error(ts.formatDiagnostics(errors,{getCanonicalFileName:x=>x,getCurrentDirectory:process.cwd,getNewLine:()=> '\n'}))
 program.emit()
}
fs.copyFileSync('manifest.json','dist/manifest.json')
fs.copyFileSync('entrypoints/popup/index.html','dist/popup.html')
fs.cpSync('icons','dist/icons',{recursive:true})
