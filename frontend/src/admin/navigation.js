import SpaceDashboardOutlinedIcon from '@mui/icons-material/SpaceDashboardOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import LocalOfferOutlinedIcon from '@mui/icons-material/LocalOfferOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import WidgetsOutlinedIcon from '@mui/icons-material/WidgetsOutlined';
import CardGiftcardOutlinedIcon from '@mui/icons-material/CardGiftcardOutlined';
import ViewCarouselOutlinedIcon from '@mui/icons-material/ViewCarouselOutlined';
import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
import WebAssetOutlinedIcon from '@mui/icons-material/WebAssetOutlined';
import ArticleOutlinedIcon from '@mui/icons-material/ArticleOutlined';
import QuizOutlinedIcon from '@mui/icons-material/QuizOutlined';
import RateReviewOutlinedIcon from '@mui/icons-material/RateReviewOutlined';
import KeyOutlinedIcon from '@mui/icons-material/KeyOutlined';
import ForumOutlinedIcon from '@mui/icons-material/ForumOutlined';
import ContactMailOutlinedIcon from '@mui/icons-material/ContactMailOutlined';
import MarkEmailReadOutlinedIcon from '@mui/icons-material/MarkEmailReadOutlined';

/**
 * Admin information architecture. `path` is relative to /admin.
 * Groups follow the jobs the store owner does: sell → catalogue → site content → settings.
 */
export const NAV_GROUPS = [
  {
    items: [
      { path: '', label: 'סקירה כללית', icon: SpaceDashboardOutlinedIcon, end: true }
    ]
  },
  {
    label: 'מכירות',
    items: [
      { path: 'orders', label: 'הזמנות', icon: ReceiptLongOutlinedIcon },
      { path: 'coupons', label: 'קופונים', icon: LocalOfferOutlinedIcon },
      { path: 'feedback', label: 'משוב לקוחות', icon: ForumOutlinedIcon }
    ]
  },
  {
    label: 'ניוזלטר',
    items: [
      { path: 'newsletter/campaigns', label: 'קמפיינים', icon: MarkEmailReadOutlinedIcon },
      { path: 'newsletter/subscribers', label: 'מנויים', icon: ContactMailOutlinedIcon }
    ]
  },
  {
    label: 'קטלוג',
    items: [
      { path: 'products', label: 'מוצרים', icon: Inventory2OutlinedIcon },
      { path: 'bundles', label: 'באנדלים', icon: WidgetsOutlinedIcon },
      { path: 'gifts', label: 'מתנות', icon: CardGiftcardOutlinedIcon }
    ]
  },
  {
    label: 'תוכן האתר',
    items: [
      { path: 'promo-slides', label: 'מודעות (סליידר)', icon: ViewCarouselOutlinedIcon },
      { path: 'announcements', label: 'פס הודעות', icon: CampaignOutlinedIcon },
      { path: 'banners', label: 'באנרים', icon: WebAssetOutlinedIcon },
      { path: 'homepage-text', label: 'טקסט בדף הבית', icon: ArticleOutlinedIcon },
      { path: 'faq', label: 'שאלות נפוצות', icon: QuizOutlinedIcon },
      { path: 'reviews', label: 'ביקורות לקוחות', icon: RateReviewOutlinedIcon }
    ]
  },
  {
    label: 'הגדרות',
    items: [
      { path: 'credentials', label: 'פרטי התחברות', icon: KeyOutlinedIcon }
    ]
  }
];

export const adminPath = (path = '') => (path ? `/admin/${path}` : '/admin');
