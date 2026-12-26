export type Language = 'es' | 'en';

export interface BuiltInScoreTranslation {
  title: string;
  subtitle: string;
  difficulty: string;
}

export interface TranslationBundle {
  meta: {
    pageTitle: string;
  };
  header: {
    subtitle88Keys: string;
    selectPieceAria: string;
    savedGroupLabel: string;
    builtInGroupLabel: string;
    importBtn: string;
    importTitle: string;
    namingAria: string;
    namingHidden: string;
    keyboardViewAria: string;
    full88: string;
    full88Title: string;
    songRange: string;
    songRangeTitle: string;
    sheetBtn: string;
    sheetTitleToggle: string;
    sheetUnavailableTitle: string;
    midiBtn: string;
    midiActiveFallback: string;
    midiConnectedTitle: (deviceName: string) => string;
    midiDisconnectedTitle: string;
    languageAria: string;
  };
  sheet: {
    ariaLabel: string;
    generatedFromMidiBadge: string;
    generatedFromMidiTitle: string;
    strippedPartsBadge: string;
    pdfEngineBadge: string;
    downloadMxlBtn: string;
    downloadMxlTitle: string;
    zoomOutAria: string;
    zoomInAria: string;
    hideBtn: string;
    hideTitle: string;
    rendering: string;
    hiddenBannerPrefix: string;
    showBtn: string;
  };
  stage: {
    waitPlayPrefix: string;
    pdfSkippedPrefix: string;
    pianoOnlyNotice: string;
    pianoOnlySuffix: string;
    savedToDeviceNotice: string;
    audioReady: string;
    audioLoading: string;
    audioFallback: string;
    audioIdle: string;
    unsupportedFormatError: string;
    canvasAria: string;
    measurePrefix: string;
    loopLabel: (label: 'A' | 'B') => string;
    keyboardAria: string;
  };
  controls: {
    sectionAria: string;
    timelineAria: string;
    timelineValueText: (current: string, total: string) => string;
    measureLabel: string;
    play: string;
    pause: string;
    playTitle: string;
    pauseTitle: string;
    restartAria: string;
    restartTitle: string;
    leftHandShort: string;
    leftHandTitle: string;
    rightHandShort: string;
    rightHandTitle: string;
    waitMode: string;
    waitModeTitle: string;
    loopAB: string;
    loopABTitle: string;
    loopRangeAria: string;
    loopStartAria: string;
    loopEndAria: string;
    speedLabel: string;
    speedValueText: (pct: number, bpm: number) => string;
    speedPresetsAria: string;
    bpmUnit: string;
    metronomeAria: string;
    metronomeTitle: string;
    muteAria: string;
    unmuteAria: string;
    volumeAria: string;
    volumeValueText: (pct: number) => string;
  };
  importModal: {
    title: string;
    closeAria: string;
    dropzoneAria: string;
    analyzingPdf: string;
    processingFile: string;
    dropzonePrompt: string;
    dropzoneFormatsLead: string;
    dropzonePdfNote: string;
    dropzoneFormatsAnd: string;
    omrChecking: string;
    omrReady: string;
    omrMissingApp: string;
    omrOffline: string;
    retryBtn: string;
    retryTitle: string;
    pdfPagesLabel: string;
    pdfPagesExample: string;
    pdfPagesPlaceholder: string;
    pdfPagesHint: string;
    savedSectionTitle: (count: number) => string;
    measuresCount: (count: number) => string;
    downloadMxlAria: (title: string) => string;
    downloadMxlTitle: string;
    deleteAria: (title: string) => string;
    deleteTitle: string;
    privacyNotePrefix: string;
    privacyNoteHighlight: string;
    privacyNoteSuffix: string;
    builtInSectionTitle: string;
    closeBtn: string;
    genericImportError: string;
  };
  midiModal: {
    title: string;
    closeAria: string;
    unsupportedLead: string;
    unsupportedBody: string;
    instructionsLead: string;
    instructionsBold: string;
    instructionsMid: string;
    instructionsBtn: string;
    instructionsEnd: string;
    instructionsWait: string;
    instructionsTail: string;
    detectedHeading: (count: number) => string;
    detectBtn: string;
    emptyDevices: string;
    connectedState: string;
    disconnectedState: string;
    unknownManufacturer: string;
    disconnectBtn: string;
    useBtn: string;
    webAudioLabel: string;
    webAudioHint: string;
    lastNoteLabel: string;
    waitingInput: string;
    doneBtn: string;
    genericMidiError: string;
  };
  builtInScores: Record<string, BuiltInScoreTranslation>;
}

export const TRANSLATIONS: Record<Language, TranslationBundle> = {
  es: {
    meta: {
      pageTitle: 'PiaKnow — Aprende y practica piano',
    },
    header: {
      subtitle88Keys: '88 teclas',
      selectPieceAria: 'Seleccionar pieza',
      savedGroupLabel: 'Mi biblioteca (este dispositivo)',
      builtInGroupLabel: 'Biblioteca integrada',
      importBtn: 'Importar',
      importTitle: 'Importar PDF, MusicXML (.xml, .musicxml, .mxl) o MIDI (.mid)',
      namingAria: 'Nomenclatura de las notas',
      namingHidden: 'Oculto',
      keyboardViewAria: 'Vista del teclado',
      full88: '88 teclas',
      full88Title: 'Mostrar las 88 teclas completas (La0 - Do8)',
      songRange: 'Zoom canción',
      songRangeTitle: 'Hacer zoom al rango de teclas usado por la pieza',
      sheetBtn: 'Partitura',
      sheetTitleToggle: 'Mostrar u ocultar la partitura superior',
      sheetUnavailableTitle: 'Partitura no disponible para esta pieza',
      midiBtn: 'MIDI',
      midiActiveFallback: 'MIDI activo',
      midiConnectedTitle: (deviceName) => `MIDI conectado: ${deviceName}`,
      midiDisconnectedTitle: 'Conectar teclado MIDI (USB o Bluetooth)',
      languageAria: 'Idioma de la interfaz',
    },
    sheet: {
      ariaLabel: 'Partitura tradicional sincronizada',
      generatedFromMidiBadge: 'Vista generada desde MIDI',
      generatedFromMidiTitle: 'Cuantizada automáticamente a rejilla de semicorcheas desde un archivo MIDI',
      strippedPartsBadge: 'Solo piano (pentagramas extra omitidos)',
      pdfEngineBadge: 'PDF → Audiveris',
      downloadMxlBtn: 'Descargar .mxl',
      downloadMxlTitle: 'Descargar esta partitura limpia (solo piano) en formato .mxl para reutilizarla sin servidor',
      zoomOutAria: 'Reducir zoom de partitura',
      zoomInAria: 'Aumentar zoom de partitura',
      hideBtn: 'Ocultar',
      hideTitle: 'Ocultar partitura para ampliar las barras cayendo',
      rendering: 'Renderizando partitura…',
      hiddenBannerPrefix: 'Partitura oculta',
      showBtn: 'Mostrar partitura',
    },
    stage: {
      waitPlayPrefix: 'Toca:',
      pdfSkippedPrefix: 'PDF convertido (página(s) sin pentagramas omitidas:',
      pianoOnlyNotice: 'Modo solo piano: se omitieron pistas de voz/guitarra.',
      pianoOnlySuffix: ' · Modo solo piano activo.',
      savedToDeviceNotice: 'Guardada en "Mi biblioteca" de este dispositivo.',
      audioReady: 'Piano acústico cargado',
      audioLoading: 'Cargando samples de piano…',
      audioFallback: 'Síntesis local activa',
      audioIdle: 'Pulsa Reproducir o una tecla',
      unsupportedFormatError: 'Formato no soportado. Usa archivos .pdf, .musicxml, .xml, .mxl, .mid o .midi.',
      canvasAria: 'Visualizador de barras cayendo',
      measurePrefix: 'C.',
      loopLabel: (label) => `Bucle ${label}`,
      keyboardAria: 'Teclado de piano de 88 teclas',
    },
    controls: {
      sectionAria: 'Controles de reproducción y práctica',
      timelineAria: 'Posición en la pieza',
      timelineValueText: (current, total) => `${current} de ${total}`,
      measureLabel: 'Compás',
      play: 'Reproducir',
      pause: 'Pausa',
      playTitle: 'Reproducir (Espacio)',
      pauseTitle: 'Pausar (Espacio)',
      restartAria: 'Reiniciar pieza',
      restartTitle: 'Reiniciar (R)',
      leftHandShort: 'MI',
      leftHandTitle: 'Activar/silenciar Mano Izquierda (clave de Fa)',
      rightHandShort: 'MD',
      rightHandTitle: 'Activar/silenciar Mano Derecha (clave de Sol)',
      waitMode: 'Modo Espera',
      waitModeTitle: 'Pausa en cada nota hasta que la toques en tu piano o pantalla',
      loopAB: 'Bucle A-B',
      loopABTitle: 'Repetir en bucle el rango de compases A–B',
      loopRangeAria: 'Rango de compases del bucle',
      loopStartAria: 'Compás inicial del bucle',
      loopEndAria: 'Compás final del bucle',
      speedLabel: 'Vel.',
      speedValueText: (pct, bpm) => `${pct} por ciento, ${bpm} pulsaciones por minuto`,
      speedPresetsAria: 'Velocidad rápida',
      bpmUnit: 'BPM',
      metronomeAria: 'Metrónomo',
      metronomeTitle: 'Activar/desactivar metrónomo',
      muteAria: 'Silenciar',
      unmuteAria: 'Reactivar sonido',
      volumeAria: 'Volumen',
      volumeValueText: (pct) => `${pct} por ciento`,
    },
    importModal: {
      title: 'Importar partitura o elegir pieza',
      closeAria: 'Cerrar ventana',
      dropzoneAria: 'Seleccionar archivo PDF, MusicXML o MIDI',
      analyzingPdf: 'Analizando PDF con Audiveris en tu Mac… puede tardar 15–60 s',
      processingFile: 'Procesando partitura en el navegador…',
      dropzonePrompt: 'Arrastra aquí tu archivo o haz clic para seleccionarlo',
      dropzoneFormatsLead: 'Formatos compatibles:',
      dropzonePdfNote: '(vía Audiveris local)',
      dropzoneFormatsAnd: 'y',
      omrChecking: 'Comprobando motor PDF local (127.0.0.1:3001)…',
      omrReady: 'Motor PDF local (Audiveris) listo en tu equipo.',
      omrMissingApp: 'Servidor OMR activo, pero Audiveris no está instalado en /Applications.',
      omrOffline: 'Motor PDF local apagado — ejecuta npm run omr-server en tu equipo para convertir PDFs.',
      retryBtn: 'Reintentar',
      retryTitle: 'Volver a comprobar el servidor PDF local',
      pdfPagesLabel: 'Páginas PDF (opcional, ej.',
      pdfPagesExample: '1-7',
      pdfPagesPlaceholder: 'Automático',
      pdfPagesHint: 'Si lo dejas vacío, PiaKnow omite automáticamente portadas sin pentagramas.',
      savedSectionTitle: (count) => `Mi biblioteca (guardadas en este dispositivo · ${count})`,
      measuresCount: (count) => `${count} compases`,
      downloadMxlAria: (title) => `Descargar ${title} en .mxl`,
      downloadMxlTitle: 'Descargar .mxl para pasarlo a tu tablet',
      deleteAria: (title) => `Eliminar ${title}`,
      deleteTitle: 'Eliminar de este dispositivo',
      privacyNotePrefix: 'Las partituras que importes se guardan de forma privada en este navegador (no se suben a GitHub). Para llevar una canción a tu tablet junto al piano, pulsa',
      privacyNoteHighlight: 'Descargar .mxl',
      privacyNoteSuffix: 'e impórtala una vez en la tablet.',
      builtInSectionTitle: 'Biblioteca integrada',
      closeBtn: 'Cerrar',
      genericImportError: 'No se pudo cargar el archivo seleccionado.',
    },
    midiModal: {
      title: 'Conexión MIDI (USB / Bluetooth)',
      closeAria: 'Cerrar ventana',
      unsupportedLead: 'Tu navegador no incluye Web MIDI API. Para conectar tu piano digital por cable USB o Bluetooth MIDI, abre PiaKnow en',
      unsupportedBody: 'o',
      instructionsLead: 'Conecta tu',
      instructionsBold: 'piano digital de 88 teclas',
      instructionsMid: 'mediante cable USB-B → USB o Bluetooth MIDI emparejado con tu equipo y pulsa',
      instructionsBtn: 'Detectar dispositivos',
      instructionsEnd: '. Al activar',
      instructionsWait: 'Modo Espera',
      instructionsTail: ', la app avanzará conforme pulses las teclas correctas en tu piano.',
      detectedHeading: (count) => `Entradas MIDI detectadas (${count})`,
      detectBtn: 'Detectar dispositivos',
      emptyDevices: 'Ningún teclado conectado todavía.',
      connectedState: 'Conectado',
      disconnectedState: 'Desconectado',
      unknownManufacturer: 'Desconocido',
      disconnectBtn: 'Desconectar',
      useBtn: 'Usar',
      webAudioLabel: 'Sonido web al tocar MIDI',
      webAudioHint: '(desactivado por defecto para evitar eco con los altavoces de tu piano)',
      lastNoteLabel: 'Última nota recibida:',
      waitingInput: 'Esperando pulsación…',
      doneBtn: 'Listo',
      genericMidiError: 'No se pudo acceder a los dispositivos MIDI.',
    },
    builtInScores: {
      'fur-elise': {
        title: 'Para Elisa (Für Elise)',
        subtitle: 'Tema principal · La menor · 3/8',
        difficulty: 'Fácil',
      },
      'bach-prelude-c': {
        title: 'Preludio en Do Mayor',
        subtitle: 'Arpegios en 4/4 · Do Mayor',
        difficulty: 'Fácil',
      },
      'minuet-g': {
        title: 'Minueto en Sol Mayor',
        subtitle: 'Contrapunto clásico · 3/4 · 1 sostenido',
        difficulty: 'Intermedio',
      },
      'eb-minor-study': {
        title: 'Estudio en Mib Menor',
        subtitle: 'Acordes y bemoles · 4/4 · 6 bemoles (♩=100)',
        difficulty: 'Intermedio',
      },
    },
  },
  en: {
    meta: {
      pageTitle: 'PiaKnow — Learn and practice piano',
    },
    header: {
      subtitle88Keys: '88 keys',
      selectPieceAria: 'Select piece',
      savedGroupLabel: 'My library (this device)',
      builtInGroupLabel: 'Built-in library',
      importBtn: 'Import',
      importTitle: 'Import PDF, MusicXML (.xml, .musicxml, .mxl) or MIDI (.mid)',
      namingAria: 'Note naming format',
      namingHidden: 'Hidden',
      keyboardViewAria: 'Keyboard view',
      full88: '88 keys',
      full88Title: 'Show all 88 keys (A0 - C8)',
      songRange: 'Song zoom',
      songRangeTitle: 'Zoom into the key range used by this piece',
      sheetBtn: 'Sheet',
      sheetTitleToggle: 'Show or hide the sheet music panel',
      sheetUnavailableTitle: 'Sheet music unavailable for this piece',
      midiBtn: 'MIDI',
      midiActiveFallback: 'MIDI active',
      midiConnectedTitle: (deviceName) => `MIDI connected: ${deviceName}`,
      midiDisconnectedTitle: 'Connect MIDI keyboard (USB or Bluetooth)',
      languageAria: 'Interface language',
    },
    sheet: {
      ariaLabel: 'Synchronized sheet music',
      generatedFromMidiBadge: 'Generated from MIDI',
      generatedFromMidiTitle: 'Automatically quantized to a 16th-note grid from a MIDI file',
      strippedPartsBadge: 'Piano only (extra staves omitted)',
      pdfEngineBadge: 'PDF → Audiveris',
      downloadMxlBtn: 'Download .mxl',
      downloadMxlTitle: 'Download this clean piano-only score as .mxl to reuse without a server',
      zoomOutAria: 'Zoom out sheet music',
      zoomInAria: 'Zoom in sheet music',
      hideBtn: 'Hide',
      hideTitle: 'Hide sheet music to enlarge the falling notes',
      rendering: 'Rendering sheet music…',
      hiddenBannerPrefix: 'Sheet music hidden',
      showBtn: 'Show sheet',
    },
    stage: {
      waitPlayPrefix: 'Play:',
      pdfSkippedPrefix: 'PDF converted (page(s) without staves skipped:',
      pianoOnlyNotice: 'Piano-only mode: vocal/guitar tracks were omitted.',
      pianoOnlySuffix: ' · Piano-only mode active.',
      savedToDeviceNotice: 'Saved to "My library" on this device.',
      audioReady: 'Acoustic piano loaded',
      audioLoading: 'Loading piano samples…',
      audioFallback: 'Local synth active',
      audioIdle: 'Press Play or a key',
      unsupportedFormatError: 'Unsupported format. Use .pdf, .musicxml, .xml, .mxl, .mid, or .midi files.',
      canvasAria: 'Falling notes visualizer',
      measurePrefix: 'M.',
      loopLabel: (label) => `Loop ${label}`,
      keyboardAria: '88-key piano keyboard',
    },
    controls: {
      sectionAria: 'Playback and practice controls',
      timelineAria: 'Playback position',
      timelineValueText: (current, total) => `${current} of ${total}`,
      measureLabel: 'Measure',
      play: 'Play',
      pause: 'Pause',
      playTitle: 'Play (Space)',
      pauseTitle: 'Pause (Space)',
      restartAria: 'Restart piece',
      restartTitle: 'Restart (R)',
      leftHandShort: 'LH',
      leftHandTitle: 'Toggle Left Hand (bass clef)',
      rightHandShort: 'RH',
      rightHandTitle: 'Toggle Right Hand (treble clef)',
      waitMode: 'Wait Mode',
      waitModeTitle: 'Pauses at each note until you play it on your piano or screen',
      loopAB: 'Loop A-B',
      loopABTitle: 'Repeat measure range A–B',
      loopRangeAria: 'Loop measure range',
      loopStartAria: 'Loop start measure',
      loopEndAria: 'Loop end measure',
      speedLabel: 'Speed',
      speedValueText: (pct, bpm) => `${pct} percent, ${bpm} beats per minute`,
      speedPresetsAria: 'Quick speed presets',
      bpmUnit: 'BPM',
      metronomeAria: 'Metronome',
      metronomeTitle: 'Toggle metronome',
      muteAria: 'Mute',
      unmuteAria: 'Unmute',
      volumeAria: 'Volume',
      volumeValueText: (pct) => `${pct} percent`,
    },
    importModal: {
      title: 'Import score or pick a piece',
      closeAria: 'Close dialog',
      dropzoneAria: 'Select a PDF, MusicXML, or MIDI file',
      analyzingPdf: 'Analyzing PDF with local Audiveris… this may take 15–60 s',
      processingFile: 'Processing score in your browser…',
      dropzonePrompt: 'Drag & drop your file here or click to browse',
      dropzoneFormatsLead: 'Supported formats:',
      dropzonePdfNote: '(via local Audiveris)',
      dropzoneFormatsAnd: 'and',
      omrChecking: 'Checking local PDF engine (127.0.0.1:3001)…',
      omrReady: 'Local PDF engine (Audiveris) is ready on your computer.',
      omrMissingApp: 'OMR server is running, but Audiveris was not found in /Applications.',
      omrOffline: 'Local PDF engine offline — run npm run omr-server on your computer to convert PDFs.',
      retryBtn: 'Retry',
      retryTitle: 'Re-check local PDF server',
      pdfPagesLabel: 'PDF pages (optional, e.g.',
      pdfPagesExample: '1-7',
      pdfPagesPlaceholder: 'Auto',
      pdfPagesHint: 'Leave blank to let PiaKnow automatically skip cover pages without staves.',
      savedSectionTitle: (count) => `My library (saved on this device · ${count})`,
      measuresCount: (count) => `${count} measures`,
      downloadMxlAria: (title) => `Download ${title} as .mxl`,
      downloadMxlTitle: 'Download .mxl to transfer to your tablet',
      deleteAria: (title) => `Delete ${title}`,
      deleteTitle: 'Remove from this device',
      privacyNotePrefix: 'Imported scores stay privately saved in this browser (never uploaded to GitHub). To move a song to a tablet next to your piano, click',
      privacyNoteHighlight: 'Download .mxl',
      privacyNoteSuffix: 'and import it once on the tablet.',
      builtInSectionTitle: 'Built-in library',
      closeBtn: 'Close',
      genericImportError: 'Could not load the selected file.',
    },
    midiModal: {
      title: 'MIDI Connection (USB / Bluetooth)',
      closeAria: 'Close dialog',
      unsupportedLead: 'Your browser does not support the Web MIDI API. To connect your digital piano over USB or Bluetooth MIDI, open PiaKnow in',
      unsupportedBody: 'or',
      instructionsLead: 'Connect your',
      instructionsBold: '88-key digital piano',
      instructionsMid: 'using a USB-B → USB cable or Bluetooth MIDI paired with your computer, then click',
      instructionsBtn: 'Detect devices',
      instructionsEnd: '. With',
      instructionsWait: 'Wait Mode',
      instructionsTail: 'enabled, playback advances as you play the right keys on your piano.',
      detectedHeading: (count) => `Detected MIDI inputs (${count})`,
      detectBtn: 'Detect devices',
      emptyDevices: 'No keyboard connected yet.',
      connectedState: 'Connected',
      disconnectedState: 'Disconnected',
      unknownManufacturer: 'Unknown',
      disconnectBtn: 'Disconnect',
      useBtn: 'Use',
      webAudioLabel: 'Play web audio on MIDI input',
      webAudioHint: '(off by default to avoid echo with your piano speakers)',
      lastNoteLabel: 'Last note received:',
      waitingInput: 'Waiting for input…',
      doneBtn: 'Done',
      genericMidiError: 'Could not access MIDI devices.',
    },
    builtInScores: {
      'fur-elise': {
        title: 'Für Elise',
        subtitle: 'Main theme · A minor · 3/8',
        difficulty: 'Easy',
      },
      'bach-prelude-c': {
        title: 'Prelude in C Major',
        subtitle: '4/4 arpeggios · C Major',
        difficulty: 'Easy',
      },
      'minuet-g': {
        title: 'Minuet in G Major',
        subtitle: 'Classical counterpoint · 3/4 · 1 sharp',
        difficulty: 'Intermediate',
      },
      'eb-minor-study': {
        title: 'Study in Eb Minor',
        subtitle: 'Chords & flats · 4/4 · 6 flats (♩=100)',
        difficulty: 'Intermediate',
      },
    },
  },
};
