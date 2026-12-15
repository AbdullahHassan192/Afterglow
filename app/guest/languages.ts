const english = {
  make: "Share a photo",
  welcome: "Share a photo or a note with {names}. The best ones go in their wedding newspaper.",
  intro: "Take a photo or choose one to share with the couple.",
  shared: "Photos shared so far: {count}",
  camera: "Take a photo",
  choose: "Choose a photo",
  headline: "Headline",
  caption: "Caption",
  byline: "By",
  optional: "Optional",


  read: "Read the newspaper",



  invite: "Share a photo",
  full: "The couple has reached their submission limit.",
  paused: "The couple has paused submissions.",
  another: "Share another photo",
  captionHint: "Add a caption or a message for the couple",
  adjustPhoto: "Adjust photo",


  leaveMessage: "Leave a note",
  messageText: "Your message",

  messageSent: "Message sent for review.",
  sendMessage: "Send message for review",
  messageRetry: "We couldn’t confirm delivery. Retry to send the same message.",
  retryMessage: "Retry message",
};
export type Language = "en" | "es" | "it" | "ur";
const translations: Record<Language, typeof english> = {
  en: english,
  es: {
    make: "Comparte una foto",
    welcome: "Comparte una foto o una nota con {names}. Las mejores irán a su periódico de boda.",
    intro: "Toma o elige una foto para compartir con la pareja.",
    shared: "Fotos compartidas hasta ahora: {count}",
    camera: "Tomar una foto",
    choose: "Elegir una foto",
    headline: "Titular",
    caption: "Pie de foto",
    byline: "Autoría",
    optional: "Opcional",


    read: "Leer el periódico",



    invite: "Compartir una foto",
    full: "Este periódico está lleno.",
    paused: "La pareja ha pausado los envíos.",
    another: "Compartir otra foto",
    captionHint: "Añade un pie de foto o un mensaje para la pareja",
    adjustPhoto: "Ajustar foto",


    leaveMessage: "Deja un mensaje para la pareja",
    messageText: "Tu mensaje",

    messageSent: "Mensaje enviado para revisión.",
    sendMessage: "Enviar mensaje para revisión",
    messageRetry: "No pudimos confirmar la entrega. Reintenta para enviar el mismo mensaje.",
    retryMessage: "Reintentar el envío",
  },
  it: {
    make: "Condividi una foto",
    welcome: "Condividi una foto o un messaggio con {names}. I più belli finiranno nel loro giornale di nozze.",
    intro: "Scatta o scegli una foto da condividere con la coppia.",
    shared: "Foto condivise finora: {count}",
    camera: "Scatta una foto",
    choose: "Scegli una foto",
    headline: "Titolo",
    caption: "Didascalia",
    byline: "Firma",
    optional: "Facoltativo",


    read: "Leggi il giornale",



    invite: "Condividi una foto",
    full: "Questo giornale è al completo.",
    paused: "La coppia ha sospeso gli invii.",
    another: "Condividi un’altra foto",
    captionHint: "Aggiungi una didascalia o un messaggio per la coppia",
    adjustPhoto: "Regola la foto",


    leaveMessage: "Lascia un messaggio per la coppia",
    messageText: "Il tuo messaggio",

    messageSent: "Messaggio inviato per la revisione.",
    sendMessage: "Invia il messaggio per la revisione",
    messageRetry: "Non abbiamo potuto confermare l’invio. Riprova a inviare lo stesso messaggio.",
    retryMessage: "Riprova l’invio",
  },
  ur: {
    make: "تصویر شیئر کریں",
    welcome: "{names} کے ساتھ کوئی تصویر یا پیغام شیئر کریں۔ بہترین ان کے شادی کے اخبار میں شامل ہوں گے۔",
    intro: "جوڑے کے ساتھ شیئر کرنے کے لیے تصویر لیں یا منتخب کریں۔",
    shared: "اب تک شیئر کی گئی تصاویر: {count}",
    camera: "تصویر لیں",
    choose: "تصویر منتخب کریں",
    headline: "سرخی",
    caption: "تصویر کی تفصیل",
    byline: "لکھنے والے کا نام",
    optional: "اختیاری",


    read: "اخبار پڑھیں",



    invite: "تصویر شیئر کریں",
    full: "یہ اخبار بھر چکا ہے۔",
    paused: "جوڑے نے کہانیاں وصول کرنا روک دی ہیں۔",
    another: "ایک اور تصویر شیئر کریں",
    captionHint: "تصویر کی تفصیل یا جوڑے کے لیے پیغام لکھیں",
    adjustPhoto: "تصویر درست کریں",


    leaveMessage: "جوڑے کے لیے پیغام چھوڑیں",
    messageText: "آپ کا پیغام",

    messageSent: "پیغام جائزے کے لیے بھیج دیا گیا۔",
    sendMessage: "پیغام جائزے کے لیے بھیجیں",
    messageRetry: "پیغام کی ترسیل کی تصدیق نہیں ہو سکی۔ وہی پیغام دوبارہ بھیجیں۔",
    retryMessage: "پیغام دوبارہ بھیجیں",
  },
};
export const languageLabels = { en: "English", es: "Español", it: "Italiano", ur: "اردو" } as const;
export const words = (language?: Language) => translations[language ?? "en"] ?? english;
