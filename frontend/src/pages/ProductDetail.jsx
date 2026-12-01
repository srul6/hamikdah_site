
import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchProducts } from '../api/products';
import {
  Container, Typography, Button, Grid, Card, CardMedia, Box, IconButton, CardContent,
  useMediaQuery, useTheme
} from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ExtensionIcon from '@mui/icons-material/Extension';
import StraightenIcon from '@mui/icons-material/Straighten';
import ChildCareIcon from '@mui/icons-material/ChildCare';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import { Link } from 'react-router-dom';
import Lightbox from '../components/Lightbox';
import { useLanguage } from '../contexts/LanguageContext';
import { translations } from '../translations/translations';
import { getImageUrl } from '../utils/imageUtils';
import { getProductPath, isMikdashProduct as checkIsMikdashProduct } from '../utils/productSlug';
import ChildrenPlayingSection from '../components/ChildrenPlayingSection';
import PriceDisplay from '../components/PriceDisplay';
import { computeProductPricing } from '../utils/productPricing';
import { buttonProps } from '../utils/a11y';

export default function ProductDetail({
  onAddToCart,
  product: productProp = null,
  allProducts: allProductsProp = null
}) {
  const navigate = useNavigate();
  const [product, setProduct] = useState(productProp || null);
  const [allProducts, setAllProducts] = useState(allProductsProp || []);
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [galleryScroll, setGalleryScroll] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [isSticky, setIsSticky] = useState(true); // Start as sticky (at bottom)
  const [hasReachedTarget, setHasReachedTarget] = useState(false);
  const [selectedColor, setSelectedColor] = useState(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const { language, isHebrew } = useLanguage();
  const t = translations[language];
  const theme = useTheme();
  // Desktop gets the compact two-column layout; phones keep the original stacked one
  const isDesktop = useMediaQuery(theme.breakpoints.up('md'), { noSsr: true });

  const buttonTargetRef = useRef(null); // Reference to the target position

  // Get the appropriate name and description based on language
  const productName = product ? (isHebrew ? product.name_he : product.name_en) : '';
  const productDescription = product ? (isHebrew ? product.description_he : product.description_en) : '';

  // Styling flag only — page choice is made by ProductPageRouter from product data
  const isMikdashProduct = checkIsMikdashProduct(product);

  // Color functionality
  const hasMultipleColors = product?.colors && Array.isArray(product.colors) && product.colors.length > 0;

  // Sync product from router (avoids duplicate fetchProductById)
  useEffect(() => {
    if (productProp) {
      setProduct(productProp);
      setSelectedColor(null);
    }
  }, [productProp]);

  // Initialize selected color when product loads
  useEffect(() => {
    if (hasMultipleColors && !selectedColor) {
      setSelectedColor(product.colors[0]);
    }
  }, [product, hasMultipleColors, selectedColor]);

  // Get current images based on selected color
  const getCurrentImages = () => {
    if (!product) return [];

    if (hasMultipleColors && selectedColor) {
      // Use selected color's images
      const colorImages = [selectedColor.mainImage, ...(selectedColor.extraImages || [])];
      return colorImages.filter(img => img); // Remove any null/undefined images
    } else {
      // Use default product images
      const defaultImages = [product.homepageimage, ...(product.extraimages || [])];
      return defaultImages.filter(img => img);
    }
  };

  // Get main image based on selected color
  const getMainImage = () => {
    if (hasMultipleColors && selectedColor) {
      return selectedColor.mainImage || product.homepageimage;
    }
    return product?.homepageimage;
  };

  const handleColorSelect = (color) => {
    setSelectedColor(color);
    setActiveImageIndex(0);
  };

  useEffect(() => {
    setActiveImageIndex(0);
  }, [product?.id]);

  // Related products only (main product comes from router)
  useEffect(() => {
    if (!product?.id) return undefined;

    const applyRelated = (products) => {
      const list = Array.isArray(products) ? products : [];
      setAllProducts(list);
      const currentId = product.id;
      const filtered = list
        .filter((p) => p.id !== currentId && p.id !== parseInt(currentId, 10))
        .slice(0, 4);
      setRelatedProducts(filtered);
    };

    if (Array.isArray(allProductsProp) && allProductsProp.length > 0) {
      applyRelated(allProductsProp);
      return undefined;
    }

    fetchProducts().then(applyRelated);
    return undefined;
  }, [product?.id, allProductsProp]);

  // Scroll tracking for sticky button behavior
  useEffect(() => {
    const handleScroll = () => {
      if (buttonTargetRef.current) {
        const rect = buttonTargetRef.current.getBoundingClientRect();
        const windowHeight = window.innerHeight;

        // If the target position is visible or has been scrolled past
        if (rect.top <= windowHeight - 100) { // 100px buffer from bottom
          if (isSticky) {
            setIsSticky(false);
            setHasReachedTarget(true);
          }
        } else {
          // If scrolling back up and target is out of view
          if (!isSticky && hasReachedTarget) {
            setIsSticky(true);
          }
        }
      }
    };

    window.addEventListener('scroll', handleScroll);
    window.addEventListener('resize', handleScroll);

    // Initial check
    handleScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleScroll);
    };
  }, [isSticky, hasReachedTarget]);

  const scrollGallery = (direction) => {
    const container = document.getElementById('gallery-container');
    if (container) {
      const scrollAmount = 320; // 300px card + 16px gap
      const newScroll = direction === 'left'
        ? Math.max(0, galleryScroll - scrollAmount)
        : galleryScroll + scrollAmount;
      container.scrollTo({ left: newScroll, behavior: 'smooth' });
      setGalleryScroll(newScroll);
    }
  };

  const handleRelatedProductClick = (relatedProduct) => {
    // Scroll to top and navigate to new product (Hebrew slug URL)
    window.scrollTo(0, 0);
    navigate(getProductPath(relatedProduct, allProducts));
  };

  const openLightbox = (index) => {
    setLightboxIndex(index);
    setLightboxOpen(true);
  };

  const closeLightbox = () => {
    setLightboxOpen(false);
  };

  const navigateLightbox = (direction) => {
    if (direction === 'prev' && lightboxIndex > 0) {
      setLightboxIndex(lightboxIndex - 1);
    } else if (direction === 'next' && lightboxIndex < getAllImages().length - 1) {
      setLightboxIndex(lightboxIndex + 1);
    }
  };

  const getAllImages = () => {
    const currentImages = getCurrentImages();
    return currentImages.map(img => getImageUrl(img));
  };


  const swatchBackgroundSx = (color) => ({
    backgroundColor: color.colorValues && color.colorValues.length === 1 ? color.colorValues[0] : 'transparent',
    background: color.colorValues && color.colorValues.length > 1 ?
      (color.colorValues.length === 2 ?
        `linear-gradient(90deg, ${color.colorValues[0]} 50%, ${color.colorValues[1]} 50%)` :
        `conic-gradient(${color.colorValues.map((c, i) => `${c} ${i * (360 / color.colorValues.length)}deg ${(i + 1) * (360 / color.colorValues.length)}deg`).join(', ')})`
      ) : undefined
  });

  const colorLabel = (color, index) =>
    (isHebrew ? (color.name_he || color.name_en) : (color.name_en || color.name_he)) || `${t.colors} ${index + 1}`;

  const renderDesktopTop = () => {
    const images = getCurrentImages();
    const activeImage = images[activeImageIndex] || getMainImage();
    const mainHeight = { md: 460, lg: 540 };
    const accentBorder = '1px solid rgba(197, 60, 33, 0.2)';

    const dimensionLines = [
      product?.height && (isHebrew ? `גובה – ${product.height}` : `Height – ${product.height}`),
      product?.width && (isHebrew ? `רוחב – ${product.width}` : `Width – ${product.width}`),
      product?.length && (isHebrew ? `אורך – ${product.length}` : `Length – ${product.length}`)
    ].filter(Boolean);

    const features = [
      {
        key: 'time',
        Icon: AccessTimeIcon,
        label: isHebrew ? 'זמן בנייה' : 'Building Time',
        lines: [product?.buildingTime
          ? (isHebrew ? `±${product.buildingTime} שעות` : `±${product.buildingTime} hours`)
          : (isHebrew ? '±1 שעות' : '±1 hours')]
      },
      {
        key: 'pieces',
        Icon: ExtensionIcon,
        label: isHebrew ? 'מספר חלקים' : 'Number of Pieces',
        lines: [product?.pieces || (isHebrew ? '500' : '500+')]
      },
      {
        key: 'age',
        Icon: ChildCareIcon,
        label: isHebrew ? 'גיל מומלץ' : 'Recommended Age',
        lines: [product?.recommendedAge || '8+']
      },
      {
        key: 'booklet',
        Icon: MenuBookIcon,
        label: isHebrew ? 'חוברת הוראות' : 'Instruction Booklet',
        lines: [isHebrew ? 'מפורטת, כלולה בערכה' : 'Detailed, included']
      },
      ...(dimensionLines.length ? [{
        key: 'dims',
        Icon: StraightenIcon,
        label: isHebrew ? 'מידות' : 'Dimensions',
        lines: dimensionLines
      }] : [])
    ];

    const sectionHeadingSx = { fontWeight: 600, color: '#c53c21', fontSize: '1.05rem', mb: 1.5 };

    return (
      <Container maxWidth="lg" sx={{ pt: 4, pb: 2 }}>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr)',
            gap: { md: 4, lg: 6 },
            alignItems: 'start',
            direction: isHebrew ? 'rtl' : 'ltr'
          }}
        >
          {/* Images: vertical thumbnails on the left of the main image */}
          <Box sx={{ display: 'flex', gap: 1.5, direction: 'ltr', alignItems: 'flex-start' }}>
            {images.length > 1 && (
              <Box
                role="list"
                aria-label={t.gallery}
                sx={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 1.25,
                  flexShrink: 0,
                  maxHeight: mainHeight,
                  overflowY: 'auto',
                  p: '3px',
                  scrollbarWidth: 'none',
                  '&::-webkit-scrollbar': { display: 'none' }
                }}
              >
                {images.map((img, idx) => {
                  const active = idx === activeImageIndex;
                  return (
                    <Box key={idx} role="listitem">
                      <Box
                        component="button"
                        type="button"
                        onClick={() => setActiveImageIndex(idx)}
                        aria-label={t.a11yImageN.replace('{n}', idx + 1)}
                        aria-current={active ? 'true' : undefined}
                        sx={{
                          display: 'block',
                          width: { md: 72, lg: 84 },
                          height: { md: 72, lg: 84 },
                          p: 0,
                          borderRadius: 2,
                          overflow: 'hidden',
                          cursor: 'pointer',
                          background: 'transparent',
                          border: active ? '2px solid #c53c21' : accentBorder,
                          opacity: active ? 1 : 0.7,
                          transition: 'opacity 0.2s ease, border-color 0.2s ease',
                          '&:hover': { opacity: 1, background: 'transparent' }
                        }}
                      >
                        <Box
                          component="img"
                          src={getImageUrl(img)}
                          alt=""
                          loading="lazy"
                          sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      </Box>
                    </Box>
                  );
                })}
              </Box>
            )}

            <Box
              {...buttonProps(() => openLightbox(activeImageIndex))}
              sx={{
                flex: 1,
                minWidth: 0,
                height: mainHeight,
                borderRadius: 3,
                overflow: 'hidden',
                cursor: 'zoom-in',
                boxShadow: '0 8px 32px rgba(0, 0, 0, 0.08)',
                '& img': { transition: 'transform 0.45s ease' },
                '&:hover img': { transform: 'scale(1.03)' }
              }}
            >
              <Box
                component="img"
                src={getImageUrl(activeImage)}
                alt={productName}
                sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
            </Box>
          </Box>

          {/* Product panel */}
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
            <Box>
              <Typography
                component="h2"
                sx={{
                  fontWeight: 600,
                  color: '#1d1d1f',
                  fontSize: { md: '1.9rem', lg: '2.2rem' },
                  lineHeight: 1.2,
                  mb: 1
                }}
              >
                {productName}
              </Typography>
              <Typography component="div" sx={{ fontWeight: 600, color: '#c53c21', fontSize: { md: '1.4rem', lg: '1.6rem' } }}>
                <PriceDisplay
                  pricing={computeProductPricing(product)}
                  regularSx={{ color: '#1d1d1f' }}
                  finalSx={{ color: 'inherit' }}
                />
              </Typography>
            </Box>

            {/* Colors + features in one card */}
            <Box
              sx={{
                border: accentBorder,
                borderRadius: 3,
                backgroundColor: 'rgba(255, 255, 255, 0.45)',
                p: { md: 2.5, lg: 3 },
                display: 'flex',
                flexDirection: 'column',
                gap: 2.5
              }}
            >
              {hasMultipleColors && (
                <>
                  <Box>
                    <Typography sx={sectionHeadingSx}>
                      {t.colors}
                      {selectedColor && (
                        <Box component="span" sx={{ color: '#1d1d1f', fontWeight: 400 }}>
                          {`: ${colorLabel(selectedColor, product.colors.indexOf(selectedColor))}`}
                        </Box>
                      )}
                    </Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1.5 }}>
                      {product.colors.map((color, index) => {
                        const selected = selectedColor === color;
                        return (
                          <Box
                            key={index}
                            {...buttonProps(() => handleColorSelect(color), {
                              'aria-pressed': selected,
                              'aria-label': colorLabel(color, index),
                              title: colorLabel(color, index)
                            })}
                            sx={{
                              width: 36,
                              height: 36,
                              borderRadius: '50%',
                              cursor: 'pointer',
                              ...swatchBackgroundSx(color),
                              boxShadow: selected
                                ? '0 0 0 2px #f5f0e3, 0 0 0 4px #c53c21'
                                : '0 0 0 1px rgba(0, 0, 0, 0.15)',
                              transition: 'box-shadow 0.2s ease, transform 0.2s ease',
                              '&:hover': { transform: 'scale(1.08)' }
                            }}
                          />
                        );
                      })}
                    </Box>
                  </Box>
                  <Box sx={{ height: '1px', backgroundColor: 'rgba(197, 60, 33, 0.15)' }} />
                </>
              )}

              <Box>
                <Typography sx={sectionHeadingSx}>
                  {isHebrew ? 'מאפייני המוצר' : 'Product Features'}
                </Typography>
                <Box
                  component="ul"
                  sx={{
                    listStyle: 'none',
                    p: 0,
                    m: 0,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    columnGap: 2,
                    rowGap: 2
                  }}
                >
                  {features.map(({ key, Icon, label, lines }) => (
                    <Box component="li" key={key} sx={{ display: 'flex', alignItems: 'flex-start', gap: 1.25, minWidth: 0 }}>
                      <Box
                        aria-hidden
                        sx={{
                          width: 36,
                          height: 36,
                          borderRadius: '50%',
                          backgroundColor: 'rgba(197, 60, 33, 0.08)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}
                      >
                        <Icon sx={{ fontSize: 20, color: '#c53c21' }} />
                      </Box>
                      <Box sx={{ minWidth: 0 }}>
                        <Typography sx={{ fontSize: '0.85rem', color: '#66666b', lineHeight: 1.3 }}>{label}</Typography>
                        {lines.map((line) => (
                          <Typography key={line} sx={{ fontSize: '1rem', fontWeight: 600, color: '#1d1d1f', lineHeight: 1.35 }}>
                            {line}
                          </Typography>
                        ))}
                      </Box>
                    </Box>
                  ))}
                </Box>
              </Box>
            </Box>

            <Box ref={buttonTargetRef}>
              <Button
                variant="contained"
                fullWidth
                onClick={() => onAddToCart && onAddToCart(product, selectedColor)}
                disabled={!product || product.quantity <= 0}
                sx={{
                  backgroundColor: '#c53c21',
                  color: 'rgba(245, 240, 227, 1)',
                  py: 1.5,
                  fontSize: '1.2rem',
                  fontWeight: 600,
                  borderRadius: 3,
                  boxShadow: '0 4px 16px rgba(229, 90, 61, 0.3)',
                  transition: 'all 0.3s ease',
                  '&:hover': {
                    backgroundColor: 'rgba(229, 90, 61, 0.9)',
                    transform: 'translateY(-2px)',
                    boxShadow: '0 8px 24px rgba(229, 90, 61, 0.4)'
                  },
                  '&:disabled': { backgroundColor: '#ccc', color: '#999', boxShadow: 'none' }
                }}
              >
                {product && product.quantity > 0 ?
                  (isHebrew ? 'הוסף לסל' : 'Add to Cart') :
                  (isHebrew ? 'בקרוב' : 'Coming Soon')
                }
              </Button>
            </Box>
          </Box>
        </Box>

        {/* A little about the product */}
        {productDescription && (
          <Box sx={{ mt: 6, pt: 5, borderTop: accentBorder, direction: isHebrew ? 'rtl' : 'ltr' }}>
            <Typography component="h2" sx={{ fontWeight: 600, color: '#c53c21', fontSize: '1.6rem', mb: 1.5 }}>
              {isHebrew ? 'קצת על המוצר' : 'A Bit About the Product'}
            </Typography>
            <Typography sx={{ color: '#1d1d1f', fontSize: '1.15rem', lineHeight: 1.7, maxWidth: 860, whiteSpace: 'pre-line' }}>
              {productDescription}
            </Typography>
          </Box>
        )}

        {Array.isArray(product?.childrenPlaying) && product.childrenPlaying.length > 0 && (
          <Box sx={{ mt: 5, pt: 5, borderTop: accentBorder }}>
            <ChildrenPlayingSection media={product.childrenPlaying} isHebrew={isHebrew} theme="light" />
          </Box>
        )}
      </Container>
    );
  };

  if (!product) return (
    <Container sx={{ py: 8 }}>
      <Typography variant="h5" sx={{ textAlign: 'center', color: '#66666b' }}>
        Loading...
      </Typography>
    </Container>
  );

  return (
    <Box sx={{
      backgroundColor: isMikdashProduct ? '#002144' : 'rgba(245, 240, 227, 0.9)',
      pt: 0,
      minHeight: '100vh',
      transition: 'background-color 0.5s ease'
    }}>
      {isDesktop && renderDesktopTop()}

      {/* Phone layout (unchanged) */}
      {!isDesktop && (<>
      {/* Hero Image Section */}
      <Container maxWidth="lg" sx={{ py: 4 }}>
        <Box
          sx={{
            width: '100%',
            height: { xs: '45vh', sm: '60vh', md: '85vh' }, // Reduced height for all screen sizes
            position: 'relative',
            overflow: 'hidden',
            borderRadius: 2,
            cursor: 'pointer'
          }}
          {...buttonProps(() => openLightbox(0))}
        >
          <CardMedia
            component="img"
            sx={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              borderRadius: 2
            }}
            image={getImageUrl(getMainImage())}
            alt={productName}
          />
        </Box>
      </Container>

      {/* Horizontal Scrolling Gallery */}
      {getCurrentImages().length > 1 && (
        <Container maxWidth="lg" sx={{ pb: 8 }}>
          <Typography
            variant="h4"
            sx={{
              fontWeight: 600,
              color: '#1d1d1f',
              mb: 2,
              textAlign: 'center'
            }}
          >
            {t.gallery}
          </Typography>
          <Box sx={{ position: 'relative' }}>
            <Box
              id="gallery-container"
              sx={{
                display: 'flex',
                gap: 2,
                overflowX: 'auto',
                padding: 0.5,
                scrollbarWidth: 'none',
                msOverflowStyle: 'none',
                direction: isHebrew ? 'rtl' : 'ltr',
                '&::-webkit-scrollbar': {
                  display: 'none'
                }
              }}
            >
              {getCurrentImages().slice(1).map((img, idx) => (
                <Card
                  key={idx}
                  // +1 because main image is at index 0
                  {...buttonProps(() => openLightbox(idx + 1), {
                    'aria-label': t.a11yImageN.replace('{n}', idx + 2)
                  })}
                  sx={{
                    minWidth: { xs: 230, sm: 300, md: 400 },
                    height: { xs: 230, sm: 300, md: 400 }, // Reduced gallery height
                    flexShrink: 0,
                    borderRadius: 2,
                    overflow: 'hidden',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                    cursor: 'pointer',
                    transition: 'transform 0.2s ease',
                    display: 'flex',
                    flexDirection: 'column',
                    position: 'relative',
                    '& img': {
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0
                    },
                    '&:hover': {
                      transform: 'scale(1.02)'
                    }
                  }}
                >
                  <CardMedia
                    component="img"
                    sx={{
                      width: '100% !important',
                      height: '100% !important',
                      objectFit: 'cover !important',
                      objectPosition: 'center !important',
                      maxWidth: '100% !important',
                      maxHeight: '100% !important',
                      minWidth: '100% !important',
                      minHeight: '100% !important',
                      display: 'block !important',
                      flexShrink: '0 !important',
                      aspectRatio: '1 / 1',
                      borderRadius: '8px',
                      position: 'absolute !important',
                      top: '0 !important',
                      left: '0 !important',
                      right: '0 !important',
                      bottom: '0 !important'
                    }}
                    image={getImageUrl(img)}
                    alt={`${productName} gallery ${idx + 1}`}
                    loading="lazy"
                  />
                </Card>
              ))}
            </Box>
          </Box>
        </Container>
      )}

      {/* Color Selection Section */}
      {hasMultipleColors && (
        <Container maxWidth="lg" sx={{ my: 3, mb: { xs: 5, sm: 8, md: 8, lg: 8 } }}>
          {/* Colors Heading */}
          <Typography
            variant="h4"
            sx={{
              color: '#c53c21',
              fontWeight: 600,
              textAlign: isHebrew ? 'right' : 'left',
              fontSize: { xs: '1.5rem', sm: '1.7rem', md: '1.8rem' },
              mb: 2,
              maxWidth: { xs: '80%', sm: '80%', md: '80%', lg: '70%' },
              mx: 'auto',
              direction: isHebrew ? 'rtl' : 'ltr'
            }}
          >
            {isHebrew ? 'צבעים' : 'Colors'}
          </Typography>

          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 2,
              justifyContent: 'flex-start',
              maxWidth: { xs: '80%', sm: '80%', md: '80%', lg: '70%' },
              mx: 'auto',
              direction: isHebrew ? 'rtl' : 'ltr'
            }}
          >
            {product.colors.map((color, index) => (
              <Box
                key={index}
                {...buttonProps(() => handleColorSelect(color), {
                  'aria-pressed': selectedColor === color,
                  'aria-label': (isHebrew ? (color.name_he || color.name_en) : (color.name_en || color.name_he))
                    || `${t.colors} ${index + 1}`
                })}
                sx={{
                  position: 'relative',
                  cursor: 'pointer',
                  transition: 'all 0.3s ease',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  '&:hover': {
                    transform: 'scale(1.05)'
                  }
                }}
              >
                {/* Color Circle */}
                <Box
                  sx={{
                    width: { xs: 40, sm: 50, md: 70 },
                    height: { xs: 40, sm: 50, md: 70 },
                    borderRadius: '50%',
                    border: selectedColor === color ? '1px solid #c53c21' : '2px solid #e0e0e0',
                    boxShadow: selectedColor === color ? '0 4px 20px rgba(229, 90, 61, 0.3)' : '0 2px 8px rgba(0, 0, 0, 0.1)',
                    transition: 'all 0.3s ease',
                    position: 'relative',
                    overflow: 'hidden',
                    // Handle single color
                    backgroundColor: color.colorValues && color.colorValues.length === 1 ? color.colorValues[0] : 'transparent',
                    // Handle multiple colors with gradient or split
                    background: color.colorValues && color.colorValues.length > 1 ?
                      (color.colorValues.length === 2 ?
                        `linear-gradient(90deg, ${color.colorValues[0]} 50%, ${color.colorValues[1]} 50%)` :
                        `conic-gradient(${color.colorValues.map((c, i) => `${c} ${i * (360 / color.colorValues.length)}deg ${(i + 1) * (360 / color.colorValues.length)}deg`).join(', ')})`
                      ) : undefined
                  }}
                >

                </Box>


              </Box>
            ))}
          </Box>
        </Container>

      )}
      {/* Divider between colors and description */}
      <Box
        sx={{
          width: { xs: '60%', sm: '60%', md: '60%' },
          height: '1px',
          backgroundColor: 'rgba(229, 90, 61, 0.2)',
          mx: 'auto',
          mb: 2
        }}
      />

      {/* Product Info Section */}
      <Container maxWidth="lg" sx={{ py: 4 }}>
        {/* A Bit About the Product Heading */}
        <Typography
          variant="h4"
          sx={{
            color: '#c53c21',
            fontWeight: 600,
            textAlign: isHebrew ? 'right' : 'left',
            fontSize: { xs: '1.5rem', sm: '1.7rem', md: '1.8rem' },
            mb: 2,
            maxWidth: { xs: '80%', sm: '80%', md: '80%', lg: '70%' },
            mx: 'auto',
            direction: isHebrew ? 'rtl' : 'ltr'
          }}
        >
          {isHebrew ? 'קצת על המוצר' : 'A Bit About the Product'}
        </Typography>

        {/* Description Section */}
        <Typography
          variant="body1"
          sx={{
            color: '#1d1d1f',
            lineHeight: 1.6,
            textAlign: isHebrew ? 'right' : 'left',
            fontSize: { xs: '1.1rem', sm: '1.2rem', md: '1.5rem' },
            mb: 4,
            maxWidth: { xs: '80%', sm: '80%', md: '80%', lg: '70%' },
            mx: 'auto',
            direction: isHebrew ? 'rtl' : 'ltr',
            transition: 'font-size 0.3s ease, max-width 0.3s ease'
          }}
        >
          {productDescription}
        </Typography>

        {Array.isArray(product?.childrenPlaying) && product.childrenPlaying.length > 0 && (
          <Box
            sx={{
              width: { xs: '60%', sm: '70%', md: '80%' },
              height: '1px',
              backgroundColor: 'rgba(229, 90, 61, 0.2)',
              mx: 'auto',
              mb: 4
            }}
          />
        )}

        <ChildrenPlayingSection
          media={product?.childrenPlaying}
          isHebrew={isHebrew}
          theme="light"
        />

        {/* Divider between description / kids playing and features */}
        <Box
          sx={{
            width: { xs: '60%', sm: '70%', md: '80%' },
            height: '1px',
            backgroundColor: 'rgba(229, 90, 61, 0.2)',
            mx: 'auto',
            mb: 4,
            mt: product?.childrenPlaying?.length ? 4 : 0
          }}
        />

        {/* Product Features Heading */}
        <Typography
          variant="h4"
          sx={{
            color: '#c53c21',
            fontWeight: 600,
            textAlign: isHebrew ? 'right' : 'left',
            fontSize: { xs: '1.5rem', sm: '1.7rem', md: '1.8rem' },
            mb: 3,
            maxWidth: { xs: '80%', sm: '80%', md: '80%', lg: '70%' },
            mx: 'auto',
            direction: isHebrew ? 'rtl' : 'ltr'
          }}
        >
          {isHebrew ? 'מאפייני המוצר' : 'Product Features'}
        </Typography>

        {/* Product Features Section */}
        <Box
          sx={{
            maxWidth: { xs: '80%', sm: '80%', md: '80%', lg: '70%' },
            mx: 'auto',
            mb: 4,
            direction: isHebrew ? 'rtl' : 'ltr'
          }}
        >
          <Grid container spacing={3} justifyContent="center">
            {/* Building Time */}
            <Grid item xs={12} sm={6} md={4}>
              <Card
                sx={{
                  p: 3,
                  textAlign: 'center',
                  backgroundColor: 'rgba(245, 240, 227, 0.8)',
                  border: '1px solid rgba(229, 90, 61, 0.2)',
                  borderRadius: 3,
                  transition: 'all 0.3s ease',
                  '&:hover': {
                    backgroundColor: 'rgba(245, 240, 227, 1)',
                    border: '1px solid rgba(229, 90, 61, 0.4)',
                    transform: 'translateY(-2px)',
                    boxShadow: '0 8px 24px rgba(229, 90, 61, 0.15)'
                  }
                }}
              >
                <AccessTimeIcon
                  sx={{
                    fontSize: { xs: '2rem', md: '2.5rem' },
                    color: '#c53c21',
                    mb: 1
                  }}
                />
                <Typography
                  variant="h6"
                  sx={{
                    fontWeight: 600,
                    color: '#1d1d1f',
                    mb: 0,
                    fontSize: { xs: '1rem', md: '1.2rem' }
                  }}
                >
                  {isHebrew ? 'זמן בנייה' : 'Building Time'}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{
                    color: '#c53c21',
                    fontWeight: 600,
                    fontSize: { xs: '1.1rem', md: '1.3rem' }
                  }}
                >
                  {product?.buildingTime ?
                    (isHebrew ? `±${product.buildingTime} שעות` : `±${product.buildingTime} hours`) :
                    (isHebrew ? '±1 שעות' : '±1 hours')
                  }
                </Typography>
              </Card>
            </Grid>
            {/* Number of Pieces */}
            <Grid item xs={12} sm={6} md={4}>
              <Card
                sx={{
                  p: 3,
                  textAlign: 'center',
                  backgroundColor: 'rgba(245, 240, 227, 0.8)',
                  border: '1px solid rgba(229, 90, 61, 0.2)',
                  borderRadius: 3,
                  transition: 'all 0.3s ease',
                  '&:hover': {
                    backgroundColor: 'rgba(245, 240, 227, 1)',
                    border: '1px solid rgba(229, 90, 61, 0.4)',
                    transform: 'translateY(-2px)',
                    boxShadow: '0 8px 24px rgba(229, 90, 61, 0.15)'
                  }
                }}
              >
                <ExtensionIcon
                  sx={{
                    fontSize: { xs: '2rem', md: '2.5rem' },
                    color: '#c53c21',
                    mb: 1
                  }}
                />
                <Typography
                  variant="h6"
                  sx={{
                    fontWeight: 600,
                    color: '#1d1d1f',
                    mb: 0,
                    fontSize: { xs: '1rem', md: '1.2rem' }
                  }}
                >
                  {isHebrew ? 'מספר חלקים' : 'Number of Pieces'}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{
                    color: '#c53c21',
                    fontWeight: 600,
                    fontSize: { xs: '1.1rem', md: '1.3rem' }
                  }}
                >
                  {product?.pieces || (isHebrew ? '500' : '500+')}
                </Typography>
              </Card>
            </Grid>

            {/* Size */}
            <Grid item xs={12} sm={6} md={4}>
              <Card
                sx={{
                  p: 3,
                  textAlign: 'center',
                  backgroundColor: 'rgba(245, 240, 227, 0.8)',
                  border: '1px solid rgba(229, 90, 61, 0.2)',
                  borderRadius: 3,
                  transition: 'all 0.3s ease',
                  '&:hover': {
                    backgroundColor: 'rgba(245, 240, 227, 1)',
                    border: '1px solid rgba(229, 90, 61, 0.4)',
                    transform: 'translateY(-2px)',
                    boxShadow: '0 8px 24px rgba(229, 90, 61, 0.15)'
                  }
                }}
              >
                <StraightenIcon
                  sx={{
                    fontSize: { xs: '2rem', md: '2.5rem' },
                    color: '#c53c21',
                    mb: 1
                  }}
                />
                <Typography
                  variant="h6"
                  sx={{
                    fontWeight: 600,
                    color: '#1d1d1f',
                    mb: 1,
                    fontSize: { xs: '1rem', md: '1.2rem' }
                  }}
                >
                  {isHebrew ? 'מידות' : 'Dimensions'}
                </Typography>
                <Box sx={{ textAlign: 'center' }}>
                  {product?.height && (
                    <Typography
                      variant="body2"
                      sx={{
                        color: '#c53c21',
                        fontWeight: 600,
                        fontSize: { xs: '0.9rem', md: '1rem' },
                        mb: 0.5
                      }}
                    >
                      {isHebrew ? `גובה – ${product.height}` : `Height – ${product.height}`}
                    </Typography>
                  )}
                  {product?.width && (
                    <Typography
                      variant="body2"
                      sx={{
                        color: '#c53c21',
                        fontWeight: 600,
                        fontSize: { xs: '0.9rem', md: '1rem' },
                        mb: 0.5
                      }}
                    >
                      {isHebrew ? `רוחב – ${product.width}` : `Width – ${product.width}`}
                    </Typography>
                  )}
                  {product?.length && (
                    <Typography
                      variant="body2"
                      sx={{
                        color: '#c53c21',
                        fontWeight: 600,
                        fontSize: { xs: '0.9rem', md: '1rem' }
                      }}
                    >
                      {isHebrew ? `אורך – ${product.length}` : `Length – ${product.length}`}
                    </Typography>
                  )}
                </Box>
              </Card>
            </Grid>

            {/* Recommended Age */}
            <Grid item xs={12} sm={6} md={4}>
              <Card
                sx={{
                  p: 3,
                  textAlign: 'center',
                  backgroundColor: 'rgba(245, 240, 227, 0.8)',
                  border: '1px solid rgba(229, 90, 61, 0.2)',
                  borderRadius: 3,
                  transition: 'all 0.3s ease',
                  '&:hover': {
                    backgroundColor: 'rgba(245, 240, 227, 1)',
                    border: '1px solid rgba(229, 90, 61, 0.4)',
                    transform: 'translateY(-2px)',
                    boxShadow: '0 8px 24px rgba(229, 90, 61, 0.15)'
                  }
                }}
              >
                <ChildCareIcon
                  sx={{
                    fontSize: { xs: '2rem', md: '2.5rem' },
                    color: '#c53c21',
                    mb: 1
                  }}
                />
                <Typography
                  variant="h6"
                  sx={{
                    fontWeight: 600,
                    color: '#1d1d1f',
                    mb: 0,
                    fontSize: { xs: '1rem', md: '1.2rem' }
                  }}
                >
                  {isHebrew ? 'גיל מומלץ' : 'Recommended Age'}
                </Typography>
                <Typography
                  variant="body2"
                  sx={{
                    color: '#c53c21',
                    fontWeight: 600,
                    fontSize: { xs: '1.1rem', md: '1.3rem' }
                  }}
                >
                  {product?.recommendedAge || (isHebrew ? '8+' : '8+ ')}
                </Typography>
              </Card>
            </Grid>

            {/* Instruction Booklet */}
            <Grid item xs={12} sm={6} md={4}>
              <Card
                sx={{
                  p: 3,
                  textAlign: 'center',
                  backgroundColor: 'rgba(245, 240, 227, 0.8)',
                  border: '1px solid rgba(229, 90, 61, 0.2)',
                  borderRadius: 3,
                  transition: 'all 0.3s ease',
                  '&:hover': {
                    backgroundColor: 'rgba(245, 240, 227, 1)',
                    border: '1px solid rgba(229, 90, 61, 0.4)',
                    transform: 'translateY(-2px)',
                    boxShadow: '0 8px 24px rgba(229, 90, 61, 0.15)'
                  }
                }}
              >
                <MenuBookIcon
                  sx={{
                    fontSize: { xs: '2rem', md: '2.5rem' },
                    color: '#c53c21',
                    mb: 1
                  }}
                />
                <Typography
                  variant="body2"
                  sx={{
                    color: '#c53c21',
                    fontWeight: 600,
                    fontSize: { xs: '1.1rem', md: '1.3rem' }
                  }}
                >
                  {isHebrew ? 'כולל חוברת הוראות מפורטת' : 'Detailed Booklet Instructions'}
                </Typography>
              </Card>
            </Grid>

          </Grid>
        </Box>

        {/* Divider between features and product name/price */}
        <Box
          sx={{
            width: { xs: '60%', sm: '70%', md: '80%' },
            height: '1px',
            backgroundColor: 'rgba(229, 90, 61, 0.2)',
            mx: 'auto',
            my: { xs: 5, sm: 6, md: 6, lg: 6 }
          }}
        />

        {/* Product Name and Price Section - Matching Homepage Design */}
        <Box
          sx={{
            border: '2px solid #c53c21',
            backdropFilter: 'blur(25px)',
            boxShadow: '0 8px 32px rgba(0, 0, 0, 0.08)',
            borderRadius: 3,
            width: '80%',
            maxWidth: '600px', // Add max width for better control
            margin: '0 auto', // This centers the box horizontally
            padding: { xs: '20px 26px', sm: '24px 30px', md: '28px 34px' },
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
            transition: 'all 0.3s ease',
            '&:hover': {
              boxShadow: '0 12px 40px rgba(0, 0, 0, 0.12)',
              transform: 'translateY(-2px)',

            }
          }}
        >

          {/* Center: Name and Price Container */}
          <Box
            sx={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              flex: 1,
              gap: { xs: 0, sm: 1 }
            }}
          >
            {/* Product Name */}
            <Typography
              className="product-name"
              variant="h4"
              sx={{
                fontWeight: 500,
                textAlign: 'center',
                lineHeight: 1.1,
                color: '#c53c21',
                display: '-webkit-box',
                WebkitLineClamp: 2,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                fontSize: { xs: '1.4rem', sm: '2rem', md: '2.4rem', lg: '2.8rem' },
                transition: 'font-size 0.3s ease, max-width 0.3s ease'
              }}
            >
              {productName + ' | '}
              <PriceDisplay
                pricing={computeProductPricing(product)}
                regularSx={{ color: '#1d1d1f' }}
                finalSx={{ color: 'inherit' }}
              />
            </Typography>
          </Box>
        </Box>

        {/* Add to Cart Button Target Position */}
        <Box ref={buttonTargetRef} sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}>
          {!isSticky && (
            <Button
              variant="contained"
              onClick={() => onAddToCart && onAddToCart(product, selectedColor)}
              disabled={!product || product.quantity <= 0}
              sx={{
                backgroundColor: '#c53c21', // Orange background
                color: 'rgba(245, 240, 227, 1)', // Light text color
                width: '80%',
                maxWidth: '600px', // Same max width as the box above
                padding: { xs: '12px 24px', sm: '16px 32px', md: '20px 40px' },
                fontSize: { xs: '1.1rem', sm: '1.3rem', md: '1.5rem' },
                fontWeight: 600,
                borderRadius: 3,
                boxShadow: '0 4px 16px rgba(229, 90, 61, 0.3)',
                transition: 'all 0.3s ease',
                '&:hover': {
                  backgroundColor: 'rgba(229, 90, 61, 0.9)',
                  transform: 'translateY(-2px)',
                  boxShadow: '0 8px 24px rgba(229, 90, 61, 0.4)',
                },
                '&:disabled': {
                  backgroundColor: '#ccc',
                  color: '#999',
                  boxShadow: 'none'
                }
              }}
            >
              {product && product.quantity > 0 ?
                (isHebrew ? 'הוסף לסל' : 'Add to Cart') :
                (isHebrew ? 'בקרוב' : 'Coming Soon')
              }
            </Button>
          )}
        </Box>
      </Container>
      </>)}

      {/* Related Products Section */}
      {relatedProducts.length > 0 && (
        <Box sx={{ backgroundColor: 'rgba(245, 240, 227, 1)', py: { xs: 8, md: 6 } }}>
          <Container maxWidth="lg">
            <Typography
              variant="h3"
              sx={{
                fontWeight: 600,
                color: '#1d1d1f',
                mb: 3,
                textAlign: 'center',
                fontSize: { xs: '2.5rem', md: '1.9rem' }
              }}
            >
              {t.productsThatMayInterestYou}
            </Typography>

            <Box
              sx={{
                display: 'flex',
                gap: { xs: 1, sm: 2 },
                overflowX: 'auto',
                padding: { xs: 0.5, sm: 1 },
                scrollbarWidth: 'none',
                msOverflowStyle: 'none',
                '&::-webkit-scrollbar': {
                  display: 'none'
                }
              }}
            >
              {relatedProducts.map(relatedProduct => (
                <Card
                  key={relatedProduct.id}
                  {...buttonProps(() => handleRelatedProductClick(relatedProduct))}
                  sx={{
                    minWidth: { xs: 240, sm: 280 },
                    maxWidth: { xs: 240, sm: 280 },
                    flexShrink: 0,
                    borderRadius: 2,
                    backgroundColor: 'rgba(245, 240, 227, 1)',
                    cursor: 'pointer',
                    transition: 'transform 0.2s ease',
                    border: '2px solid #c53c21',
                    display: 'flex',
                    flexDirection: 'column',
                    overflow: 'hidden',
                    '&:hover': {
                      transform: 'scale(1.02)'
                    }
                  }}
                >
                  <CardMedia
                    component="img"
                    sx={{
                      height: 200,
                      width: '100%',
                      objectFit: 'cover',
                      objectPosition: 'center',
                      flexShrink: 0,
                      borderRadius: '8px 8px 0 0'
                    }}
                    image={getImageUrl(relatedProduct.homepageimage)}
                    alt={isHebrew ? relatedProduct.name_he : relatedProduct.name_en}
                    loading="lazy"
                  />
                  <CardContent>
                    <Typography variant="h6" gutterBottom>
                      {isHebrew ? relatedProduct.name_he : relatedProduct.name_en}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      <PriceDisplay pricing={computeProductPricing(relatedProduct)} />
                    </Typography>
                  </CardContent>
                </Card>
              ))}
            </Box>
          </Container>
        </Box>
      )}

      {/* Lightbox */}
      {lightboxOpen && (
        <Lightbox
          images={getAllImages()}
          currentIndex={lightboxIndex}
          onClose={closeLightbox}
          onNavigate={navigateLightbox}
        />
      )}

      {/* Sticky Add to Cart Button */}
      {isSticky && product && (
        <Box
          sx={{
            position: 'fixed',
            bottom: 20,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1000,
            width: 'auto',
            display: 'flex',
            justifyContent: 'center',
          }}
        >
          <Button
            variant="contained"
            onClick={() => onAddToCart && onAddToCart(product, selectedColor)}
            disabled={!product || product.quantity <= 0}
            sx={{
              backgroundColor: '#c53c21',
              color: 'rgba(245, 240, 227, 1)',
              px: { xs: 4, md: 6 },
              py: { xs: 1.5, md: 2 },
              fontSize: { xs: '1.1rem', md: '1.3rem' },
              fontWeight: 600,
              borderRadius: 3,
              boxShadow: '0 8px 32px rgba(229, 90, 61, 0.4)',
              transition: 'all 0.3s ease',
              minWidth: { xs: '280px', md: '320px' },
              '&:hover': {
                backgroundColor: 'rgba(229, 90, 61, 0.9)',
                transform: 'translateY(-2px)',
                boxShadow: '0 12px 40px rgba(229, 90, 61, 0.5)',
              },
              '&:disabled': {
                backgroundColor: '#ccc',
                color: '#999',
                boxShadow: 'none'
              }
            }}
          >
            {product && product.quantity > 0 ?
              (isHebrew ? 'הוסף לסל' : 'Add to Cart') :
              (isHebrew ? 'בקרוב' : 'Coming Soon')
            }
          </Button>
        </Box>
      )}
    </Box>
  );
}