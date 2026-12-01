import React, { useEffect, useRef, useState } from 'react';
import { Card, CardMedia, IconButton } from '@mui/material';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { useLanguage } from '../contexts/LanguageContext';
import { translations } from '../translations/translations';
import { useReducedMotion } from '../contexts/AccessibilityContext';

export default function VideoCard() {
  const cardRef = useRef(null);
  const videoRef = useRef(null);
  const { language } = useLanguage();
  const t = translations[language] || translations.HE;
  const reducedMotion = useReducedMotion();
  // null = follow the default (play unless reduced motion); true/false = visitor's choice
  const [userPaused, setUserPaused] = useState(null);
  const paused = userPaused ?? reducedMotion;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (paused) {
      video.pause();
    } else {
      video.play()?.catch?.(() => {});
    }
  }, [paused]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          entry.target.style.opacity = '1';
          entry.target.style.transform = 'translateY(0) scale(1)';
        }
      },
      {
        threshold: 0.1,
        rootMargin: '0px 0px -100px 0px'
      }
    );

    if (cardRef.current) {
      observer.observe(cardRef.current);
    }

    return () => {
      if (cardRef.current) {
        observer.unobserve(cardRef.current);
      }
    };
  }, []);

  return (
    <Card
      ref={cardRef}
      sx={{
        height: 'calc(87vh - 85px)', // Same height as product cards
        position: 'relative',
        overflow: 'hidden',
        borderRadius: '15px', // More rounded corners
        boxShadow: '0 8px 32px rgba(0, 0, 0, 0.1)',
        transition: 'all 0.8s cubic-bezier(0.4, 0, 0.2, 1)', // Enhanced timing
        opacity: 0,
        transform: 'translateY(50px) scale(0.95)', // Enhanced initial state
        margin: '20px 0px 50px 0px',
        backgroundColor: 'transparent', // Transparent background
        '&:hover .video-pause-button': { opacity: 1 },
        '&:hover': {
          transform: 'translateY(-8px) scale(1.02)', // Enhanced hover effect
          boxShadow: '0 20px 60px rgba(0, 0, 0, 0.25)', // Enhanced shadow
        }
      }}
    >
      <CardMedia
        component="video"
        ref={videoRef}
        aria-hidden="true"
        sx={{
          width: '100%', // Full width - no padding needed
          height: '100%', // Full height - no padding needed
          objectFit: 'cover',
          borderRadius: '15px', // More rounded corners
          display: 'block'
        }}
        autoPlay={!paused}
        muted
        loop
        playsInline
      >
        <source src="/video.mp4" type="video/mp4" />
        Your browser does not support the video tag.
      </CardMedia>
      <IconButton
        onClick={() => setUserPaused(!paused)}
        aria-label={paused ? t.a11yPlayVideo : t.a11yPauseVideo}
        className="video-pause-button"
        sx={{
          position: 'absolute',
          bottom: 12,
          left: 12,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          color: 'white',
          transition: 'opacity 0.2s ease',
          '&:hover': { backgroundColor: 'rgba(0, 0, 0, 0.7)' },
          // Mouse devices: hidden until the video is hovered. Touch screens have
          // no hover, so it stays visible there; keyboard focus always shows it.
          '@media (hover: hover) and (pointer: fine)': {
            opacity: 0,
            '&:focus-visible': { opacity: 1 }
          }
        }}
      >
        {paused ? <PlayArrowIcon /> : <PauseIcon />}
      </IconButton>
    </Card>
  );
} 