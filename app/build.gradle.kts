import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "xyz.fpvgate.c5timer"
    compileSdk = 34

    defaultConfig {
        applicationId = "xyz.fpvgate.c5timer"
        minSdk = 26
        targetSdk = 34
        versionCode = 41
        versionName = "1.1.1-beta"
        // Clé de l'API firmware FPVGate (https://fpvgate.xyz/firmware-api-key) : lue dans
        // fpvgate-api.properties (fichier à ne pas publier), sinon vide. Elle peut aussi
        // être saisie dans l'appli (Réglages › Matériel et firmware).
        val apiProps = Properties().apply {
            val f = rootProject.file("fpvgate-api.properties")
            if (f.exists()) f.inputStream().use { load(it) }
        }
        buildConfigField("String", "FPVGATE_API_KEY", "\"" + (apiProps.getProperty("key") ?: "") + "\"")
        buildConfigField("String", "FPVGATE_API_SRC", "\"chrono-fpv-android\"")
        // Commandes vocales (Vosk, 1.1.1) : bibliothèque native seulement pour les processeurs ARM
        // des téléphones (64 et 32 bits), pour ne pas alourdir l'APK de ~20 Mo de plus (x86).
        ndk { abiFilters += listOf("arm64-v8a", "armeabi-v7a") }
    }
    // Bibliothèques natives compressées dans l'APK (Vosk : ~10 Mo par processeur sinon).
    packaging { jniLibs { useLegacyPackaging = true } }
    buildFeatures { buildConfig = true }

    // Signature de publication : lue dans keystore.properties (à la racine, jamais publié,
    // voir keystore.properties.example). Sans ce fichier, la version release n'est pas signée.
    val ksProps = Properties().apply {
        val f = rootProject.file("keystore.properties")
        if (f.exists()) f.inputStream().use { load(it) }
    }
    signingConfigs {
        if (ksProps.getProperty("storeFile") != null) create("release") {
            storeFile = rootProject.file(ksProps.getProperty("storeFile"))
            storePassword = ksProps.getProperty("storePassword")
            keyAlias = ksProps.getProperty("keyAlias")
            keyPassword = ksProps.getProperty("keyPassword")
            enableV1Signing = true
            enableV2Signing = true
            enableV3Signing = true
        }
    }

    buildTypes {
        debug { isMinifyEnabled = false }
        release {
            // Pas de réduction du code : les fonctions appelées depuis la page (JavascriptInterface)
            // doivent rester telles quelles.
            isMinifyEnabled = false
            isShrinkResources = false
            signingConfig = signingConfigs.findByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.webkit:webkit:1.11.0")
    implementation("com.github.mik3y:usb-serial-for-android:3.8.1")
    // Commandes vocales hors ligne (« Chrono pause / go / stop ») : reconnaissance Vosk, licence Apache 2.0.
    // Le modèle français (~41 Mo) n'est pas dans l'APK : téléchargé à l'activation de l'option.
    implementation("com.alphacephei:vosk-android:0.3.75")
    implementation("net.java.dev.jna:jna:5.18.1@aar")
    testImplementation("junit:junit:4.13.2")
}

// Tests JavaScript (moteur de chronométrage, statistiques, sauvegarde) : node --test.
// Sans Node.js installé, la tâche est ignorée avec un message clair (pas un échec).
val jsTest by tasks.registering {
    group = "verification"
    description = "Tests Node des fichiers de la page (src/test/js)"
    doLast {
        val hasNode = try { ProcessBuilder("node", "--version").start().waitFor() == 0 } catch (e: Exception) { false }
        if (!hasNode) { logger.warn("jsTest IGNORÉ : Node.js absent (installer Node 18+ pour lancer src/test/js)"); return@doLast }
        val files = fileTree("src/test/js") { include("*.test.mjs") }.files.map { it.path }.sorted()
        val p = ProcessBuilder(listOf("node", "--test", "--test-reporter=spec") + files).directory(projectDir).redirectErrorStream(true).start()
        val out = p.inputStream.bufferedReader().readText()
        println(out)
        if (p.waitFor() != 0) throw GradleException("jsTest : des tests JavaScript échouent (voir ci-dessus)")
    }
}
tasks.matching { it.name == "testDebugUnitTest" }.configureEach { finalizedBy(jsTest) }
