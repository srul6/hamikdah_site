
import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchProducts } from '../api/products';
import {
  Container, Typography, Button, Grid, Card, CardMedia, Box, IconButton, CardContent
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
import { useReducedMotion } from '../contexts/AccessibilityContext';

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
  const { language, isHebrew } = useLanguage();
  const t = translations[language];

  const buttonTargetRef = useRef(null); // Reference to the target position

  // Description word-by-word typewriter (desktop): starts when it scrolls into view
  const reducedMotion = useReducedMotion();
  const descRef = useRef(null);
  const [descInView, setDescInView] = useState(false);
  useEffect(() => {
    const el = descRef.current;
    if (!el || descInView) return undefined;
    if (reducedMotion || typeof IntersectionObserver === 'undefined') {
      setDescInView(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setDescInView(true);
        observer.disconnect();
      }
    }, { threshold: 0.2, rootMargin: '0px 0px -60px 0px' });
    observer.observe(el);
    return () => observer.disconnect();
  });

  const descriptionText = product ? ((isHebrew ? product.description_he : product.description_en) || '') : '';
  // Words (with the spaces kept) for the blur-in reveal
  const descriptionWords = descriptionText.split(/(\s+)/);
  const wordCount = descriptionWords.filter((w) => w.trim()).length || 1;
  // Word-by-word typewriter: about 4.5 seconds in total, whatever the length
  const [shownWords, setShownWords] = useState(0);
  useEffect(() => {
    setShownWords(0);
  }, [descriptionText]);
  useEffect(() => {
    if (!descInView || !descriptionText) return undefined;
    if (reducedMotion) {
      setShownWords(wordCount);
      return undefined;
    }
    const delay = Math.min(250, Math.max(90, 4500 / wordCount));
    const timer = window.setInterval(() => {
      setShownWords((n) => {
        if (n >= wordCount) {
          window.clearInterval(timer);
          return n;
        }
        return n + 1;
      });
    }, delay);
    return () => window.clearInterval(timer);
  }, [descInView, descriptionText, reducedMotion, wordCount]);
  const typingDone = shownWords >= wordCount;
  // Desktop vertical gallery: scroll indicator state
  const galleryColumnRef = useRef(null);
  const [galleryScrollState, setGalleryScrollState] = useState({ scrollable: false, progress: 0, visible: 1 });

  const galleryScrubRef = useRef(false);

  // Drag on the vertical snake scroller: map the pointer position to the gallery scroll
  const scrubGalleryTo = (clientY, sliderEl) => {
    const el = galleryColumnRef.current;
    if (!el || !sliderEl) return;
    const rect = sliderEl.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientY - rect.top) / rect.height));
    el.scrollTop = ratio * (el.scrollHeight - el.clientHeight);
    syncGalleryScroll();
  };

  const syncGalleryScroll = () => {
    const el = galleryColumnRef.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    const next = {
      scrollable: max > 1,
      progress: max > 0 ? el.scrollTop / max : 0,
      visible: el.scrollHeight > 0 ? el.clientHeight / el.scrollHeight : 1
    };
    // Only update when something changed (this also runs after every render)
    setGalleryScrollState((prev) => (
      prev.scrollable === next.scrollable
        && Math.abs(prev.progress - next.progress) < 0.001
        && Math.abs(prev.visible - next.visible) < 0.001
        ? prev
        : next
    ));
  };

  useEffect(() => {
    syncGalleryScroll();
    window.addEventListener('resize', syncGalleryScroll);
    return () => window.removeEventListener('resize', syncGalleryScroll);
  });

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
  };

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

  if (!product) return (
    <Container sx={{ py: 8 }}>
      <Typography variant="h5" sx={{ textAlign: 'center', color: '#66666b' }}>
        Loading...
      </Typography>
    </Container>
  );

  const renderColorSwatches = (size = { xs: 40, sm: 50, md: 70 }) => (
    <>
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
                    width: size,
                    height: size,
                    borderRadius: '50%',
                    border: selectedColor === color ? '1px solid #c53c21' : '2px solid #e0e0e0',
                    // Desktop: no colored glow behind the chosen swatch; phones keep it
                    boxShadow: selectedColor === color
                      ? { xs: '0 4px 20px rgba(229, 90, 61, 0.3)', md: 'none' }
                      : '0 2px 8px rgba(0, 0, 0, 0.1)',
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
    </>
  );

  return (
    <Box sx={{
      backgroundColor: isMikdashProduct ? '#002144' : 'rgba(245, 240, 227, 0.9)',
      pt: 0,
      minHeight: '100vh',
      transition: 'background-color 0.5s ease'
    }}>
      {/* Hero Image Section — on desktop the gallery sits in a scrolling column on its left */}
      <Container maxWidth="lg" sx={{ pt: 4, pb: { xs: 4, md: 8 } }}>
        <Box sx={{ display: 'flex', gap: 2, direction: 'ltr' }}>
        {getCurrentImages().length > 1 && galleryScrollState.scrollable && (
          // Vertical "snake" scroller for the gallery (desktop) — same look as the site's other gallery scrollers
          <Box sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center', height: '65vh', flexShrink: 0 }}>
            <Box
              role="slider"
              tabIndex={0}
              aria-orientation="vertical"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(galleryScrollState.progress * 100)}
              aria-label={t.gallery}
              onPointerDown={(e) => {
                galleryScrubRef.current = true;
                e.currentTarget.setPointerCapture?.(e.pointerId);
                scrubGalleryTo(e.clientY, e.currentTarget);
              }}
              onPointerMove={(e) => {
                if (galleryScrubRef.current) scrubGalleryTo(e.clientY, e.currentTarget);
              }}
              onPointerUp={() => { galleryScrubRef.current = false; }}
              onPointerCancel={() => { galleryScrubRef.current = false; }}
              onKeyDown={(e) => {
                const el = galleryColumnRef.current;
                if (!el) return;
                const max = el.scrollHeight - el.clientHeight;
                const step = max * 0.1;
                const moves = { ArrowDown: step, ArrowRight: step, ArrowUp: -step, ArrowLeft: -step };
                if (e.key in moves) el.scrollTop += moves[e.key];
                else if (e.key === 'Home') el.scrollTop = 0;
                else if (e.key === 'End') el.scrollTop = max;
                else return;
                e.preventDefault();
                syncGalleryScroll();
              }}
              sx={{
                width: 28,
                height: 240,
                display: 'flex',
                justifyContent: 'center',
                cursor: 'grab',
                touchAction: 'none',
                userSelect: 'none',
                outline: 'none',
                '&:active': { cursor: 'grabbing' }
              }}
            >
              <Box
                sx={{
                  position: 'relative',
                  width: '8px',
                  height: '100%',
                  backgroundColor: 'rgba(229, 90, 61, 0.25)',
                  borderRadius: '4px',
                  overflow: 'hidden'
                }}
              >
                <Box
                  sx={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '100%',
                    height: `${galleryScrollState.progress * 100}%`,
                    backgroundColor: '#c53c21',
                    borderRadius: '4px',
                    transition: 'height 0.1s ease-out'
                  }}
                />
              </Box>
            </Box>
          </Box>
        )}
        {getCurrentImages().length > 1 && (
          <Box
            ref={galleryColumnRef}
            onScroll={syncGalleryScroll}
            role="list"
            aria-label={t.gallery}
            sx={{
              display: { xs: 'none', md: 'flex' },
              flexDirection: 'column',
              gap: 2,
              width: 300,
              flexShrink: 0,
              height: '65vh',
              overflowY: 'auto',
              p: 0.5,
              scrollbarWidth: 'none',
              msOverflowStyle: 'none',
              '&::-webkit-scrollbar': { display: 'none' }
            }}
          >
            {getCurrentImages().slice(1).map((img, idx) => (
              <Card
                key={idx}
                role="listitem"
                // +1 because main image is at index 0
                {...buttonProps(() => openLightbox(idx + 1), {
                  'aria-label': t.a11yImageN.replace('{n}', idx + 2)
                })}
                sx={{
                  width: '100%',
                  height: 300,
                  flexShrink: 0,
                  borderRadius: 2,
                  overflow: 'hidden',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                  // Subtle frame, matching the main image
                  border: '1px solid rgba(197, 60, 33, 0.35)',
                  boxSizing: 'border-box',
                  cursor: 'pointer',
                  transition: 'transform 0.2s ease',
                  '&:hover': { transform: 'scale(1.02)' }
                }}
              >
                <CardMedia
                  component="img"
                  sx={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  image={getImageUrl(img)}
                  alt={`${productName} gallery ${idx + 1}`}
                  loading="lazy"
                />
              </Card>
            ))}
          </Box>
        )}
        <Box
          sx={{
            flex: 1,
            minWidth: 0,
            width: '100%',
            height: { xs: '45vh', sm: '60vh', md: '65vh' }, // Reduced height for all screen sizes
            position: 'relative',
            overflow: 'hidden',
            borderRadius: 2,
            // Subtle frame, matching the product name's frame
            // Even softer on phones
            border: { xs: '1px solid rgba(197, 60, 33, 0.25)', md: '1px solid rgba(197, 60, 33, 0.35)' },
            boxSizing: 'border-box',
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
        {/* Desktop column right of the main image: product name always, swatches when the product has colors */}
        {(
          <Box
            sx={{
              display: { xs: 'none', md: 'flex' },
              flexDirection: 'column',
              alignItems: 'center',
              // Name at the top edge of the main image, swatches at its bottom edge
              justifyContent: 'space-between',
              flexShrink: 0,
              width: 88,
              height: '65vh',
              direction: isHebrew ? 'rtl' : 'ltr'
            }}
          >
            {/* Product name, written vertically above the swatches */}
            <Typography
              aria-hidden
              sx={{
                writingMode: 'vertical-rl',
                transform: 'rotate(180deg)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                minHeight: 0,
                flexShrink: 1,
                mb: 3,
                // Rounded frame around the vertical name
                border: '1px solid rgba(197, 60, 33, 0.35)',
                borderRadius: '999px',
                px: 1,
                py: 4,
                boxSizing: 'border-box',
                maxWidth: '100%',
                color: '#c53c21',
                fontWeight: 600,
                fontSize: { md: '1.6rem', lg: '1.9rem' },
                lineHeight: 1.1,
                letterSpacing: '0.02em'
              }}
            >
              {productName}
            </Typography>
            {hasMultipleColors && (
            <Box
              role="group"
              aria-label={t.colors}
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2,
                maxHeight: '65vh',
                overflowY: 'auto',
                px: 1,
                pt: 1,
                pb: 0,
                scrollbarWidth: 'none',
                '&::-webkit-scrollbar': { display: 'none' }
              }}
            >
              {renderColorSwatches(56)}
            </Box>
            )}
          </Box>
        )}
        </Box>
      </Container>

      {/* Horizontal Scrolling Gallery */}
      {getCurrentImages().length > 1 && (
        // Phones only: on desktop the gallery is the column next to the main image
        <Container maxWidth="lg" sx={{ pb: 8, display: { xs: 'block', md: 'none' } }}>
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
                    // Subtle frame, matching the main image
                    // Even softer on phones
                    border: { xs: '1px solid rgba(197, 60, 33, 0.25)', md: '1px solid rgba(197, 60, 33, 0.35)' },
                    boxSizing: 'border-box',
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
        // Phones only: on desktop the colors sit beside the main image
        <Container maxWidth="lg" sx={{ my: 3, mb: { xs: 5, sm: 8, md: 8, lg: 8 }, display: { xs: 'block', md: 'none' } }}>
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
            {renderColorSwatches()}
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
        {/* Desktop: description and features side by side; kids playing below both.
            Phones keep the original stacked order (description, kids, features). */}
        <Box
          sx={{
            display: { xs: 'block', md: 'grid' },
            gridTemplateColumns: { md: 'minmax(0, 1fr) minmax(0, 1fr)' },
            gridTemplateAreas: { md: '"desc feat" "kids kids"' },
            columnGap: { md: 6 },
            alignItems: 'start',
            direction: isHebrew ? 'rtl' : 'ltr'
          }}
        >
        <Box ref={descRef} sx={{ gridArea: 'desc' }}>
        {/* A Bit About the Product Heading */}
        <Typography
          variant="h4"
          sx={{
            color: '#c53c21',
            fontWeight: 600,
            textAlign: { xs: isHebrew ? 'right' : 'left', md: 'center' },
            fontSize: { xs: '1.5rem', sm: '1.7rem', md: '1.8rem' },
            mb: 2,
            maxWidth: { xs: '80%', sm: '80%', md: '100%' },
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
            textAlign: { xs: isHebrew ? 'right' : 'left', md: 'center' },
            fontSize: { xs: '1.1rem', sm: '1.2rem', md: '1.5rem' },
            mb: 4,
            maxWidth: { xs: '80%', sm: '80%', md: '100%' },
            mx: 'auto',
            direction: isHebrew ? 'rtl' : 'ltr',
            transition: 'font-size 0.3s ease, max-width 0.3s ease',
            // Desktop: framed like the feature cards, with the same hover lift
            p: { md: 3 },
            backgroundColor: { md: 'rgba(245, 240, 227, 0.8)' },
            border: { md: '1px solid rgba(229, 90, 61, 0.2)' },
            borderRadius: { md: 3 },
            '@media (min-width: 900px)': {
              transition: 'all 0.3s ease',
              '&:hover': {
                backgroundColor: 'rgba(245, 240, 227, 1)',
                border: '1px solid rgba(229, 90, 61, 0.4)',
                transform: 'translateY(-2px)',
                boxShadow: '0 8px 24px rgba(229, 90, 61, 0.15)'
              }
            }
          }}
        >
          {/* Phones: plain text */}
          <Box component="span" sx={{ display: { xs: 'inline', md: 'none' } }}>
            {productDescription}
          </Box>
          {/* Desktop: typewriter that writes whole words, right to left in Hebrew.
              Hidden words still take their space, so the frame never jumps. */}
          <Box component="span" sx={{ display: { xs: 'none', md: 'inline' } }}>
            {(() => {
              let wordIndex = -1;
              return descriptionWords.map((part, i) => {
                if (!part.trim()) return part;
                wordIndex += 1;
                const visible = wordIndex < shownWords;
                const isLastShown = !typingDone && wordIndex === shownWords - 1;
                return (
                  <Box
                    key={i}
                    component="span"
                    sx={{
                      opacity: visible ? 1 : 0,
                      transition: reducedMotion ? 'none' : 'opacity 0.3s ease-out',
                      position: 'relative'
                    }}
                  >
                    {part}
                    {isLastShown && (
                      // Blinking caret after the last written word (zero width, no layout shift)
                      <Box
                        component="span"
                        aria-hidden
                        sx={{
                          position: 'absolute',
                          top: '0.1em',
                          bottom: '0.1em',
                          [isHebrew ? 'left' : 'right']: '-5px',
                          width: '2px',
                          backgroundColor: '#c53c21',
                          animation: 'typewriterCaret 0.8s steps(1) infinite',
                          '@keyframes typewriterCaret': { '50%': { opacity: 0 } }
                        }}
                      />
                    )}
                  </Box>
                );
              });
            })()}
          </Box>
        </Typography>
        </Box>

        <Box sx={{ gridArea: 'kids', mt: { md: 4 } }}>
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
        </Box>

        <Box sx={{ gridArea: 'feat' }}>
        {/* Divider between description / kids playing and features (phones only) */}
        <Box
          sx={{
            display: { xs: 'block', md: 'none' },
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
            textAlign: { xs: isHebrew ? 'right' : 'left', md: 'center' },
            fontSize: { xs: '1.5rem', sm: '1.7rem', md: '1.8rem' },
            mb: 3,
            maxWidth: { xs: '80%', sm: '80%', md: '100%' },
            mx: 'auto',
            direction: isHebrew ? 'rtl' : 'ltr'
          }}
        >
          {isHebrew ? 'מאפייני המוצר' : 'Product Features'}
        </Typography>

        {/* Product Features Section */}
        <Box
          sx={{
            maxWidth: { xs: '80%', sm: '80%', md: '100%' },
            mx: 'auto',
            mb: 4,
            direction: isHebrew ? 'rtl' : 'ltr'
          }}
        >
          <Grid container spacing={{ xs: 3, md: 2 }} justifyContent="center">
            {/* Building Time */}
            <Grid item xs={12} sm={6} md={4}>
              <Card
                sx={{
                  p: { xs: 3, md: 2 },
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
                  p: { xs: 3, md: 2 },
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
                  p: { xs: 3, md: 2 },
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
                  p: { xs: 3, md: 2 },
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
                  p: { xs: 3, md: 2 },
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
        </Box>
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

      {/* Related Products Section */}
      {relatedProducts.length > 0 && (
        <Box sx={{ backgroundColor: 'rgba(245, 240, 227, 1)', py: 8 }}>
          <Container maxWidth="lg">
            <Typography
              variant="h3"
              sx={{
                fontWeight: 600,
                color: '#1d1d1f',
                mb: 3,
                textAlign: 'center',
                fontSize: { xs: '2.5rem', md: '2.3rem' }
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