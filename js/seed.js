// Beispieldaten beim allerersten Start. Alles kann in der App geändert oder gelöscht werden.
export function seed() {
  const materials = [
    { id: 'mat-lpa8', name: 'Treppenlichtautomat LPA 8', maker: 'Theben', unit: 'Stk.' },
    { id: 'mat-lpa9', name: 'Treppenlichtautomat LPA 9', maker: 'Theben', unit: 'Stk.' },
    { id: 'mat-lpa3', name: 'Treppenlichtautomat LPA 3', maker: 'Theben', unit: 'Stk.' },
    { id: 'mat-taster', name: 'Taster', maker: '', unit: 'Stk.' },
    { id: 'mat-rahmen', name: 'Einfachrahmen', maker: '', unit: 'Stk.' },
    { id: 'mat-wippe', name: 'Wippe', maker: '', unit: 'Stk.' },
    { id: 'mat-led', name: 'LED-Leuchtmittel', maker: 'Philips', unit: 'Stk.' },
  ];
  const tasterSet = [
    { materialId: 'mat-taster', qty: 1 },
    { materialId: 'mat-rahmen', qty: 1 },
    { materialId: 'mat-wippe', qty: 1 },
  ];
  const templates = [
    {
      id: 'tpl-tla',
      name: 'Treppenhauslichtautomat erneuert',
      keywords: 'Treppenhaus Treppenlicht Automat Zeitrelais LPA',
      steps: 'Treppenhauslichtautomat erneuert\nZeit eingestellt\nFunktion geprüft\nAlle Taster kontrolliert',
      hours: 1,
      materials: [{ materialId: 'mat-lpa8', qty: 1 }],
      questions: [
        { id: 'q-tla-led', text: 'Leuchtmittel erneuert', hours: 0, materials: [{ materialId: 'mat-led', qty: 1 }] },
        { id: 'q-tla-taster', text: 'Defekten Taster erneuert', hours: 0.25, materials: tasterSet },
        { id: 'q-tla-kontr', text: 'Taster kontrolliert', hours: 0, materials: [] },
      ],
    },
    {
      id: 'tpl-taster',
      name: 'Taster im Treppenhaus erneuert',
      keywords: 'Treppenhaus Taster Lichttaster Schalter',
      steps: 'Defekten Taster im Treppenhaus erneuert',
      hours: 0.5,
      materials: tasterSet,
      questions: [
        { id: 'q-ta-funk', text: 'Funktion aller Taster geprüft', hours: 0, materials: [] },
        { id: 'q-ta-led', text: 'Leuchtmittel erneuert', hours: 0, materials: [{ materialId: 'mat-led', qty: 1 }] },
      ],
    },
  ];
  const settings = {
    id: 'settings',
    firmLines: ['Firmenname', 'Straße Nr.', 'PLZ Ort', 'Telefon'],
    logo: null,
    monteure: [{ id: 'mon-1', name: 'Mein Name' }],
    defaultMonteurIds: ['mon-1'],
    timeLabel: 'Arbeitszeit + Fahrzeit',
    lastBackup: null,
  };
  return { settings, materials, templates };
}
