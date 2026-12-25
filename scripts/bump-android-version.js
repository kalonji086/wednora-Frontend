const fs = require('node:fs')
const path = require('node:path')

const gradlePath = path.join(__dirname, '..', 'android', 'app', 'build.gradle')
const appJsonPath = path.join(__dirname, '..', 'app.json')

let gradle = fs.readFileSync(gradlePath, 'utf8')
const gradleMatch = gradle.match(/versionCode\s+(\d+)/)
if (!gradleMatch) throw new Error('versionCode introuvable dans android/app/build.gradle')

const nextVersionCode = Number(gradleMatch[1]) + 1
gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${nextVersionCode}`)
fs.writeFileSync(gradlePath, gradle)

const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'))
appJson.expo.android.versionCode = nextVersionCode
fs.writeFileSync(appJsonPath, `${JSON.stringify(appJson, null, 2)}\n`)

console.log(`Android versionCode incrémenté : ${gradleMatch[1]} -> ${nextVersionCode}`)
