import { SectionFontKey, SectionFonts } from '../types';

export type FontCategory = 'Clássicas' | 'Caligráficas' | 'Serifadas' | 'Modernas';

export type FontOption = {
  name: string;
  css: string;
  category: FontCategory;
  googleFont?: string;
};

export const FONT_CATEGORIES: Array<'Todas' | FontCategory> = [
  'Todas',
  'Clássicas',
  'Caligráficas',
  'Serifadas',
  'Modernas',
];

export const FONT_OPTIONS: FontOption[] = [
  // Clássicas do Sistema (com fallback fiel para Linux/mobile)
  { name: 'Calibri', css: "'Calibri', 'Carlito', 'Segoe UI', sans-serif", category: 'Clássicas', googleFont: 'Carlito:ital,wght@0,400;0,700;1,400' },
  { name: 'Times New Roman', css: "'Times New Roman', Times, serif", category: 'Clássicas' },
  { name: 'Arial', css: "Arial, Helvetica, sans-serif", category: 'Clássicas' },
  { name: 'Georgia', css: "Georgia, 'Times New Roman', serif", category: 'Clássicas' },
  { name: 'Garamond', css: "Garamond, 'EB Garamond', Georgia, serif", category: 'Clássicas', googleFont: 'EB+Garamond:ital,wght@0,400..700;1,400..700' },
  { name: 'Cambria', css: "Cambria, Georgia, serif", category: 'Clássicas' },
  { name: 'Palatino Linotype', css: "'Palatino Linotype', 'Book Antiqua', Palatino, serif", category: 'Clássicas' },
  { name: 'Book Antiqua', css: "'Book Antiqua', Palatino, Georgia, serif", category: 'Clássicas' },
  { name: 'Verdana', css: "Verdana, Geneva, sans-serif", category: 'Clássicas' },
  { name: 'Tahoma', css: "Tahoma, Geneva, sans-serif", category: 'Clássicas' },
  { name: 'Trebuchet MS', css: "'Trebuchet MS', Helvetica, sans-serif", category: 'Clássicas' },
  { name: 'Century Gothic', css: "'Century Gothic', 'Questrial', sans-serif", category: 'Clássicas', googleFont: 'Questrial' },
  { name: 'Courier New', css: "'Courier New', Courier, monospace", category: 'Clássicas' },
  { name: 'Brush Script MT', css: "'Brush Script MT', 'Allura', cursive", category: 'Clássicas', googleFont: 'Allura' },
  { name: 'Lucida Handwriting', css: "'Lucida Handwriting', 'Dancing Script', cursive", category: 'Clássicas', googleFont: 'Dancing+Script:wght@400..700' },

  // Caligráficas / Manuscritas (Google Fonts)
  { name: 'Great Vibes', css: "'Great Vibes', cursive", category: 'Caligráficas', googleFont: 'Great+Vibes' },
  { name: 'Dancing Script', css: "'Dancing Script', cursive", category: 'Caligráficas', googleFont: 'Dancing+Script:wght@400..700' },
  { name: 'Parisienne', css: "'Parisienne', cursive", category: 'Caligráficas', googleFont: 'Parisienne' },
  { name: 'Allura', css: "'Allura', cursive", category: 'Caligráficas', googleFont: 'Allura' },
  { name: 'Sacramento', css: "'Sacramento', cursive", category: 'Caligráficas', googleFont: 'Sacramento' },
  { name: 'Alex Brush', css: "'Alex Brush', cursive", category: 'Caligráficas', googleFont: 'Alex+Brush' },
  { name: 'Pinyon Script', css: "'Pinyon Script', cursive", category: 'Caligráficas', googleFont: 'Pinyon+Script' },
  { name: 'Tangerine', css: "'Tangerine', cursive", category: 'Caligráficas', googleFont: 'Tangerine:wght@400;700' },
  { name: 'Pacifico', css: "'Pacifico', cursive", category: 'Caligráficas', googleFont: 'Pacifico' },
  { name: 'Satisfy', css: "'Satisfy', cursive", category: 'Caligráficas', googleFont: 'Satisfy' },
  { name: 'Caveat', css: "'Caveat', cursive", category: 'Caligráficas', googleFont: 'Caveat:wght@400..700' },
  { name: 'Marck Script', css: "'Marck Script', cursive", category: 'Caligráficas', googleFont: 'Marck+Script' },
  { name: 'Yellowtail', css: "'Yellowtail', cursive", category: 'Caligráficas', googleFont: 'Yellowtail' },
  { name: 'Courgette', css: "'Courgette', cursive", category: 'Caligráficas', googleFont: 'Courgette' },
  { name: 'Kaushan Script', css: "'Kaushan Script', cursive", category: 'Caligráficas', googleFont: 'Kaushan+Script' },

  // Serifadas / Elegantes (Google Fonts)
  { name: 'Playfair Display', css: "'Playfair Display', Georgia, serif", category: 'Serifadas', googleFont: 'Playfair+Display:ital,wght@0,400..800;1,400..700' },
  { name: 'Cormorant Garamond', css: "'Cormorant Garamond', Georgia, serif", category: 'Serifadas', googleFont: 'Cormorant+Garamond:ital,wght@0,400;0,500;0,600;0,700;1,400' },
  { name: 'Cinzel', css: "'Cinzel', Georgia, serif", category: 'Serifadas', googleFont: 'Cinzel:wght@400;500;600;700' },
  { name: 'Bodoni Moda', css: "'Bodoni Moda', Georgia, serif", category: 'Serifadas', googleFont: 'Bodoni+Moda:ital,wght@0,400..700;1,400..700' },
  { name: 'Lora', css: "'Lora', Georgia, serif", category: 'Serifadas', googleFont: 'Lora:ital,wght@0,400..700;1,400..700' },
  { name: 'Merriweather', css: "'Merriweather', Georgia, serif", category: 'Serifadas', googleFont: 'Merriweather:ital,wght@0,300;0,400;0,700;1,400' },
  { name: 'Libre Baskerville', css: "'Libre Baskerville', Georgia, serif", category: 'Serifadas', googleFont: 'Libre+Baskerville:ital,wght@0,400;0,700;1,400' },
  { name: 'EB Garamond', css: "'EB Garamond', Georgia, serif", category: 'Serifadas', googleFont: 'EB+Garamond:ital,wght@0,400..700;1,400..700' },
  { name: 'Crimson Text', css: "'Crimson Text', Georgia, serif", category: 'Serifadas', googleFont: 'Crimson+Text:ital,wght@0,400;0,600;0,700;1,400' },
  { name: 'PT Serif', css: "'PT Serif', Georgia, serif", category: 'Serifadas', googleFont: 'PT+Serif:ital,wght@0,400;0,700;1,400' },
  { name: 'Source Serif 4', css: "'Source Serif 4', Georgia, serif", category: 'Serifadas', googleFont: 'Source+Serif+4:ital,wght@0,400..700;1,400..700' },
  { name: 'Abril Fatface', css: "'Abril Fatface', Georgia, serif", category: 'Serifadas', googleFont: 'Abril+Fatface' },
  { name: 'Yeseva One', css: "'Yeseva One', Georgia, serif", category: 'Serifadas', googleFont: 'Yeseva+One' },

  // Modernas / Sans-Serif (Google Fonts)
  { name: 'Plus Jakarta Sans', css: "'Plus Jakarta Sans', sans-serif", category: 'Modernas', googleFont: 'Plus+Jakarta+Sans:wght@300;400;500;600;700' },
  { name: 'Montserrat', css: "'Montserrat', sans-serif", category: 'Modernas', googleFont: 'Montserrat:ital,wght@0,300..700;1,400' },
  { name: 'Poppins', css: "'Poppins', sans-serif", category: 'Modernas', googleFont: 'Poppins:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400' },
  { name: 'Open Sans', css: "'Open Sans', sans-serif", category: 'Modernas', googleFont: 'Open+Sans:ital,wght@0,300..700;1,400' },
  { name: 'Roboto', css: "'Roboto', sans-serif", category: 'Modernas', googleFont: 'Roboto:ital,wght@0,300;0,400;0,500;0,700;1,400' },
  { name: 'Lato', css: "'Lato', sans-serif", category: 'Modernas', googleFont: 'Lato:ital,wght@0,300;0,400;0,700;1,400' },
  { name: 'Raleway', css: "'Raleway', sans-serif", category: 'Modernas', googleFont: 'Raleway:ital,wght@0,300..700;1,400' },
  { name: 'Inter', css: "'Inter', sans-serif", category: 'Modernas', googleFont: 'Inter:wght@300;400;500;600;700' },
  { name: 'Nunito', css: "'Nunito', sans-serif", category: 'Modernas', googleFont: 'Nunito:ital,wght@0,300..700;1,400' },
  { name: 'Quicksand', css: "'Quicksand', sans-serif", category: 'Modernas', googleFont: 'Quicksand:wght@400;500;600;700' },
  { name: 'Josefin Sans', css: "'Josefin Sans', sans-serif", category: 'Modernas', googleFont: 'Josefin+Sans:ital,wght@0,300..700;1,400' },
  { name: 'DM Sans', css: "'DM Sans', sans-serif", category: 'Modernas', googleFont: 'DM+Sans:ital,wght@0,400..700;1,400' },
  { name: 'Work Sans', css: "'Work Sans', sans-serif", category: 'Modernas', googleFont: 'Work+Sans:wght@300;400;500;600;700' },
  { name: 'Outfit', css: "'Outfit', sans-serif", category: 'Modernas', googleFont: 'Outfit:wght@300;400;500;600;700' },
  { name: 'Oswald', css: "'Oswald', sans-serif", category: 'Modernas', googleFont: 'Oswald:wght@300;400;500;600;700' },
  { name: 'Bebas Neue', css: "'Bebas Neue', sans-serif", category: 'Modernas', googleFont: 'Bebas+Neue' },
];

export type SectionFontMeta = {
  key: SectionFontKey;
  label: string;
  description: string;
  defaultFont: string;
  sample: string;
};

export const SECTION_FONT_CONFIG: SectionFontMeta[] = [
  { key: 'title', label: 'Título do Evento', description: 'Capa principal, menu superior e rodapé', defaultFont: 'Great Vibes', sample: 'Ana & João' },
  { key: 'storyTitle', label: 'Título — Nossa História', description: 'Título da seção de história', defaultFont: 'Great Vibes', sample: 'Nossa História' },
  { key: 'storyBody', label: 'Texto — Nossa História', description: 'Corpo do texto contando sua história', defaultFont: 'Plus Jakarta Sans', sample: 'Nos conhecemos em um dia inesquecível...' },
  { key: 'gallery', label: 'Galeria de Fotos', description: 'Título da galeria de fotos', defaultFont: 'Great Vibes', sample: 'Galeria de Fotos' },
  { key: 'location', label: 'Localização', description: 'Título da seção de endereço e mapa', defaultFont: 'Great Vibes', sample: 'Localização' },
  { key: 'rsvp', label: 'Confirmação de Presença', description: 'Título da seção RSVP', defaultFont: 'Great Vibes', sample: 'Confirme sua Presença' },
  { key: 'gifts', label: 'Lista de Presentes', description: 'Título da seção de presentes', defaultFont: 'Great Vibes', sample: 'Lista de Presentes' },
  { key: 'messages', label: 'Mural de Recados', description: 'Título da seção de mensagens', defaultFont: 'Great Vibes', sample: 'Mural de Recados' },
];

export const DEFAULT_SECTION_FONTS: Record<SectionFontKey, string> = SECTION_FONT_CONFIG.reduce(
  (acc, item) => {
    acc[item.key] = item.defaultFont;
    return acc;
  },
  {} as Record<SectionFontKey, string>
);

const fontMap = new Map<string, FontOption>(FONT_OPTIONS.map(f => [f.name.toLowerCase(), f]));

export function getFontOption(fontName?: string): FontOption | undefined {
  if (!fontName) return undefined;
  return fontMap.get(fontName.trim().toLowerCase());
}

export function resolveSectionFontName(sectionFonts: SectionFonts | undefined, key: SectionFontKey): string {
  const custom = sectionFonts?.[key];
  if (custom && fontMap.has(custom.trim().toLowerCase())) {
    return fontMap.get(custom.trim().toLowerCase())!.name;
  }
  return DEFAULT_SECTION_FONTS[key];
}

export function getFontCss(fontName?: string, fallback = "'Plus Jakarta Sans', sans-serif"): string {
  const opt = getFontOption(fontName);
  return opt ? opt.css : fallback;
}

const loadedGoogleFonts = new Set<string>(['Great+Vibes', 'Playfair+Display', 'Plus+Jakarta+Sans']);

export function loadGoogleFonts(fontNames: Array<string | undefined>): void {
  if (typeof document === 'undefined') return;

  const toLoad: string[] = [];
  for (const name of fontNames) {
    const opt = getFontOption(name);
    if (!opt?.googleFont) continue;
    const baseFamily = opt.googleFont.split(':')[0];
    if (loadedGoogleFonts.has(opt.googleFont) || loadedGoogleFonts.has(baseFamily)) continue;
    loadedGoogleFonts.add(opt.googleFont);
    toLoad.push(opt.googleFont);
  }

  if (toLoad.length === 0) return;

  // Load in safe batches so URLs stay short
  const chunkSize = 15;
  for (let i = 0; i < toLoad.length; i += chunkSize) {
    const chunk = toLoad.slice(i, i + chunkSize);
    const params = chunk.map(f => `family=${f}`).join('&');
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?${params}&display=swap`;
    document.head.appendChild(link);
  }
}
