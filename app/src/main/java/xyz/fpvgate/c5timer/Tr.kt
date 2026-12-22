package xyz.fpvgate.c5timer

import android.content.Context
import java.util.Locale

/**
 * Langue des textes affichés par la partie Android (AN-32) : messages, boîtes de dialogue, notification.
 * La page donne la langue choisie dans Réglages (C5Native.setUiLang) ; avant le premier chargement, c'est celle du
 * téléphone. Le journal de diagnostic (Diag) reste en français : il est lu par le support de l'appli.
 */
object Tr {
    @Volatile var en = false; private set
    private const val PREFS = "ui"
    private const val KEY = "lang"

    fun init(ctx: Context) {
        en = (ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null) ?: phoneLang()) == "en"
    }
    /** Rend vrai si la langue a changé. */
    fun set(ctx: Context, lang: String): Boolean {
        val e = lang == "en"
        ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, if (e) "en" else "fr").apply()
        val changed = e != en
        en = e
        return changed
    }
    fun phoneLang(): String = if (Locale.getDefault().language == "fr") "fr" else "en"
    internal fun force(english: Boolean) { en = english }   // tests
}

/** Texte français ou anglais, selon la langue de l'appli. */
fun tr(fr: String, en: String): String = if (Tr.en) en else fr

/** Raisons envoyées en français par le firmware du pont (« OTA err … ») : traduites pour l'affichage en anglais. */
private val BOX_WORDS = mapOf(
    "annulé" to "cancelled",
    "commande" to "unknown command",
    "erreur" to "error",
    "empreinte différente" to "checksum mismatch",
    "la C5 demande des octets déjà abandonnés (décalage)" to "the C5 asks for bytes already dropped (offset)",
    "la C5 est trop ancienne pour être mise à jour par la liaison (firmware < 3)" to "the C5 is too old to be updated over the link (firmware < 3)",
    "la C5 n'a pas confirmé l'image (délai)" to "the C5 didn't confirm the image (timeout)",
    "la C5 n'a pas préparé sa zone (délai)" to "the C5 didn't prepare its partition (timeout)",
    "la C5 ne répond pas (fils TX/RX, ou firmware sans mise à jour par la liaison)" to "the C5 doesn't answer (TX/RX wires, or firmware without update over the link)",
    "la C5 ne répond plus pendant l'envoi" to "the C5 stopped answering during the transfer",
    "la nouvelle image ne répond pas : la C5 reviendra seule à l'ancienne image dans la minute" to "the new image doesn't answer: the C5 will go back to the previous image by itself within a minute",
    "plus de données reçues du téléphone" to "no more data received from the phone",
    "tampon occupé" to "buffer busy", "tampon plein" to "buffer full", "trop de données" to "too much data", "écriture flash" to "flash write",
)
fun boxWord(why: String): String = if (Tr.en) BOX_WORDS[why] ?: why else why
