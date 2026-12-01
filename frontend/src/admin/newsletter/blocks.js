import TitleIcon from '@mui/icons-material/Title';
import NotesIcon from '@mui/icons-material/Notes';
import ImageOutlinedIcon from '@mui/icons-material/ImageOutlined';
import SmartButtonOutlinedIcon from '@mui/icons-material/SmartButtonOutlined';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import VerticalSplitOutlinedIcon from '@mui/icons-material/VerticalSplitOutlined';
import HorizontalRuleIcon from '@mui/icons-material/HorizontalRule';
import HeightIcon from '@mui/icons-material/Height';

/** Site palette (matches the storefront and the existing newsletter email). */
export const BRAND_COLORS = [
  { value: '#d8472a', label: 'אדום המקדש' },
  { value: '#c53c21', label: 'אדום כהה' },
  { value: '#002144', label: 'כחול כהה' },
  { value: '#8a7845', label: 'זהב' },
  { value: '#f5f0e3', label: 'קרם' },
  { value: '#ebe4d4', label: 'בז׳' },
  { value: '#ffffff', label: 'לבן' },
  { value: '#66666b', label: 'אפור' },
  { value: '#16161a', label: 'שחור' }
];

export const DEFAULT_SETTINGS = {
  bodyBg: '#ebe4d4',
  contentBg: '#ffffff',
  textColor: '#002144',
  accent: '#d8472a',
  showLogo: true
};

export const SITE_URL = 'https://bmikdash.com';

export const BLOCK_DEFS = {
  heading: { label: 'כותרת', icon: TitleIcon, create: () => ({ text: 'כותרת', size: 'md', align: 'center' }) },
  text: { label: 'טקסט', icon: NotesIcon, create: () => ({ text: 'כתבו כאן את התוכן…', align: 'right', fontSize: 16 }) },
  image: { label: 'תמונה', icon: ImageOutlinedIcon, create: () => ({ url: '', alt: '', link: '', width: 100, align: 'center', radius: 8 }) },
  button: { label: 'כפתור', icon: SmartButtonOutlinedIcon, create: () => ({ label: 'לחנות', url: SITE_URL, align: 'center', radius: 8 }) },
  product: { label: 'מוצר', icon: ShoppingBagOutlinedIcon, create: () => ({ productId: '', buttonLabel: 'לרכישה באתר', showPrice: true }) },
  imageText: { label: 'תמונה + טקסט', icon: VerticalSplitOutlinedIcon, create: () => ({ url: '', alt: '', link: '', heading: 'כותרת', text: 'טקסט קצר ליד התמונה', imageSide: 'right' }) },
  divider: { label: 'קו מפריד', icon: HorizontalRuleIcon, create: () => ({ lineColor: '#e2d9c6', thickness: 1 }) },
  spacer: { label: 'רווח', icon: HeightIcon, create: () => ({ height: 24 }) }
};

export const BLOCK_ORDER = ['heading', 'text', 'image', 'button', 'product', 'imageText', 'divider', 'spacer'];

let counter = 0;
export function newId() {
  counter += 1;
  return `b${Date.now().toString(36)}${counter}`;
}

export function createBlock(type) {
  return { id: newId(), type, ...BLOCK_DEFS[type].create(), style: { padTop: 12, padBottom: 12, padX: 24 } };
}

/** Starting content for a new campaign. */
export function starterContent() {
  return {
    settings: { ...DEFAULT_SETTINGS },
    blocks: [
      { ...createBlock('heading'), text: 'שלום מחנות המקדש', size: 'lg', style: { padTop: 8, padBottom: 8, padX: 24 } },
      { ...createBlock('text'), text: 'כתבו כאן את ההודעה שלכם.\n\nאפשר להדגיש **מילים חשובות**, לכתוב *בהטיה* ולהוסיף [קישור](https://bmikdash.com).', align: 'center' },
      { ...createBlock('button'), style: { padTop: 12, padBottom: 24, padX: 24 } }
    ]
  };
}

/** One-line description of a block for its collapsed header. */
export function blockSummary(block, products = []) {
  const clip = (s) => {
    const t = String(s || '').replace(/\s+/g, ' ').trim();
    return t.length > 42 ? `${t.slice(0, 42)}…` : t;
  };
  switch (block.type) {
    case 'heading':
    case 'text':
      return clip(block.text);
    case 'button':
      return clip(block.label);
    case 'image':
      return block.url ? clip(block.alt || 'תמונה') : 'לא נבחרה תמונה';
    case 'imageText':
      return clip(block.heading || block.text);
    case 'product': {
      const p = products.find((x) => String(x.id) === String(block.productId));
      return p ? clip(p.name_he || p.name_en) : 'לא נבחר מוצר';
    }
    case 'spacer':
      return `${block.height}px`;
    default:
      return '';
  }
}
