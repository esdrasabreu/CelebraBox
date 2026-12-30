import React, { useState, useRef, useEffect } from 'react';
import { 
  MapPin, 
  Navigation, 
  MessageSquare, 
  Heart, 
  Gift as GiftIcon, 
  Cake, 
  Menu, 
  X, 
  ChevronLeft, 
  ChevronRight, 
  Loader2, 
  Maximize2,
  Sparkles,
  Share2,
  Check,
  Clock,
  User,
  UserCheck,
  UserX,
  Search,
  ChevronDown,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useSearchParams } from 'react-router-dom';
import { useAppContext } from '../lib/AppContext';
import CountdownTimer from '../components/CountdownTimer';
import PaymentModal from '../components/PaymentModal';
import { Gift, Guest } from '../types';
import { cleanStoryText } from '../lib/textUtils';
import { parseEventDate } from '../lib/dateUtils';
import { getThemeCssVars } from '../lib/theme';
import { getFontCss, loadGoogleFonts, resolveSectionFontName } from '../lib/fonts';

export default function PublicPage() {
  const { eventDetails, gifts, messages, addMessage, guests, addGuest, updateGuest, gallery, isLoading, isNotFound, reservations } = useAppContext();
  
  const [selectedGift, setSelectedGift] = useState<Gift | null>(null);
  
  // Message Form State
  const [msgName, setMsgName] = useState('');
  const [msgContent, setMsgContent] = useState('');

  // RSVP Form & Auto-complete State
  const [searchParams] = useSearchParams();
  const initialCode = searchParams.get('code') || '';
  const [rsvpQuery, setRsvpQuery] = useState(initialCode);
  const [selectedGuest, setSelectedGuest] = useState<Guest | null>(null);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [rsvpStatus, setRsvpStatus] = useState<'idle' | 'success' | 'declined' | 'not_found'>('idle');
  const [confirmedGuestName, setConfirmedGuestName] = useState('');
  const [isSubmittingRsvp, setIsSubmittingRsvp] = useState(false);
  const rsvpContainerRef = useRef<HTMLDivElement>(null);

  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeNavSection, setActiveNavSection] = useState('home');
  const [navNotification, setNavNotification] = useState<string | null>(null);
  const shouldReduceMotion = useReducedMotion();

  // Gallery Showcase State
  const [activePhotoIndex, setActivePhotoIndex] = useState(0);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);

  const isWedding = eventDetails.eventType === 'casamento';
  const themeStyle = React.useMemo(() => getThemeCssVars(eventDetails.themeColor), [eventDetails.themeColor]);

  const titleFontName = resolveSectionFontName(eventDetails.sectionFonts, 'title');
  const storyTitleFontName = resolveSectionFontName(eventDetails.sectionFonts, 'storyTitle');
  const storyBodyFontName = resolveSectionFontName(eventDetails.sectionFonts, 'storyBody');
  const galleryFontName = resolveSectionFontName(eventDetails.sectionFonts, 'gallery');
  const locationFontName = resolveSectionFontName(eventDetails.sectionFonts, 'location');
  const rsvpFontName = resolveSectionFontName(eventDetails.sectionFonts, 'rsvp');
  const giftsFontName = resolveSectionFontName(eventDetails.sectionFonts, 'gifts');
  const messagesFontName = resolveSectionFontName(eventDetails.sectionFonts, 'messages');

  const sectionFontStyles = React.useMemo(() => ({
    title: { fontFamily: getFontCss(titleFontName) },
    storyTitle: { fontFamily: getFontCss(storyTitleFontName) },
    storyBody: { fontFamily: getFontCss(storyBodyFontName) },
    gallery: { fontFamily: getFontCss(galleryFontName) },
    location: { fontFamily: getFontCss(locationFontName) },
    rsvp: { fontFamily: getFontCss(rsvpFontName) },
    gifts: { fontFamily: getFontCss(giftsFontName) },
    messages: { fontFamily: getFontCss(messagesFontName) },
  }), [titleFontName, storyTitleFontName, storyBodyFontName, galleryFontName, locationFontName, rsvpFontName, giftsFontName, messagesFontName]);

  useEffect(() => {
    loadGoogleFonts([
      titleFontName,
      storyTitleFontName,
      storyBodyFontName,
      galleryFontName,
      locationFontName,
      rsvpFontName,
      giftsFontName,
      messagesFontName,
    ]);
  }, [titleFontName, storyTitleFontName, storyBodyFontName, galleryFontName, locationFontName, rsvpFontName, giftsFontName, messagesFontName]);

  // Refs for carousels
  const giftsRef = useRef<HTMLDivElement>(null);
  const thumbnailsRef = useRef<HTMLDivElement>(null);

  const sortedGallery = React.useMemo(() => {
    if (!gallery || gallery.length === 0) return [];
    return [...gallery].sort((a, b) => (a.order || 0) - (b.order || 0));
  }, [gallery]);

  // Keep active index in bounds
  const currentPhoto = sortedGallery.length > 0 
    ? sortedGallery[((activePhotoIndex % sortedGallery.length) + sortedGallery.length) % sortedGallery.length] 
    : null;

  const nextPhoto = () => {
    if (sortedGallery.length > 0) {
      setActivePhotoIndex(prev => (prev + 1) % sortedGallery.length);
    }
  };

  const prevPhoto = () => {
    if (sortedGallery.length > 0) {
      setActivePhotoIndex(prev => (prev - 1 + sortedGallery.length) % sortedGallery.length);
    }
  };

  // Keyboard controls for gallery lightbox
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') nextPhoto();
      if (e.key === 'ArrowLeft') prevPhoto();
      if (e.key === 'Escape') setIsLightboxOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [sortedGallery.length]);

  // Scroll spy for active navbar section
  useEffect(() => {
    const handleScroll = () => {
      const scrollPos = window.scrollY + 200;
      for (const link of navLinks) {
        const el = document.getElementById(link.id);
        if (el) {
          const top = el.offsetTop;
          const height = el.offsetHeight;
          if (scrollPos >= top && scrollPos < top + height) {
            setActiveNavSection(link.id);
            break;
          }
        }
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollCarousel = (ref: React.RefObject<HTMLDivElement>, direction: 'left' | 'right') => {
    if (ref.current) {
      const scrollAmount = ref.current.clientWidth * 0.8;
      ref.current.scrollBy({ left: direction === 'left' ? -scrollAmount : scrollAmount, behavior: 'smooth' });
    }
  };

  const handleMessageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgName.trim() || !msgContent.trim()) return;
    await addMessage({ authorName: msgName, content: msgContent });
    setMsgName('');
    setMsgContent('');
  };

  const normalizeStr = (str: string) => 
    str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

  // Suggestions filtered in real-time as the user types
  const rsvpSuggestions = React.useMemo(() => {
    const q = normalizeStr(rsvpQuery);
    if (!q || q.length < 1) return [];

    return guests.filter(g => {
      const gName = normalizeStr(g.name);
      const gCode = g.confirmationCode ? normalizeStr(g.confirmationCode) : '';
      return gName.includes(q) || gCode.includes(q);
    }).slice(0, 8);
  }, [guests, rsvpQuery]);

  // Close suggestions when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (rsvpContainerRef.current && !rsvpContainerRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSelectGuest = (guest: Guest) => {
    setSelectedGuest(guest);
    setRsvpQuery(guest.name);
    setIsDropdownOpen(false);
  };

  const handleConfirmRsvp = async (guest: Guest, targetStatus: 'Confirmado' | 'Não vai') => {
    setIsSubmittingRsvp(true);
    try {
      await updateGuest(guest.id, { status: targetStatus });
      setConfirmedGuestName(guest.name);
      setRsvpStatus(targetStatus === 'Confirmado' ? 'success' : 'declined');
      setSelectedGuest(null);
      setRsvpQuery('');
      setIsDropdownOpen(false);
    } catch (err) {
      console.warn("Error updating RSVP:", err);
    } finally {
      setIsSubmittingRsvp(false);
      setTimeout(() => setRsvpStatus('idle'), 6000);
    }
  };

  const handleRsvpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedGuest) {
      await handleConfirmRsvp(selectedGuest, 'Confirmado');
      return;
    }

    const searchInput = rsvpQuery.trim();
    if (!searchInput) return;

    // Check exact or single partial match from the guest list
    const searchName = normalizeStr(searchInput);
    let guest = guests.find(g => g.confirmationCode?.toLowerCase() === searchInput.toLowerCase());
    if (!guest) {
      guest = guests.find(g => normalizeStr(g.name) === searchName);
    }
    if (!guest && rsvpSuggestions.length === 1) {
      guest = rsvpSuggestions[0];
    }

    if (guest) {
      await handleConfirmRsvp(guest, 'Confirmado');
    } else {
      // Strictly require guest to be on the list - no self-inviting!
      setRsvpStatus('not_found');
      setTimeout(() => setRsvpStatus('idle'), 6000);
    }
  };

  const scrollToSection = (id: string, label?: string) => {
    setIsMobileMenuOpen(false);
    setActiveNavSection(id);
    if (label) {
      setNavNotification(label);
      setTimeout(() => setNavNotification(null), 2500);
    }
    const element = document.getElementById(id);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const navLinks = [
    { id: 'home', label: 'Início' },
    { id: 'about', label: 'Sobre' },
    { id: 'gallery', label: 'Galeria' },
    { id: 'location', label: 'Localização' },
    { id: 'rsvp', label: 'Confirmação' },
    { id: 'gifts', label: 'Presentes' },
    { id: 'messages', label: 'Recados' },
  ];

  const fadeUpVariant = {
    hidden: { opacity: 0, y: shouldReduceMotion ? 0 : 30 },
    visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: 'easeOut' } }
  };

  useEffect(() => {
    if (eventDetails.title) {
      document.title = `${eventDetails.title} | CelebraBox`;
      
      const setMeta = (name: string, content: string, isProperty = false) => {
        const attr = isProperty ? 'property' : 'name';
        let el = document.querySelector(`meta[${attr}="${name}"]`);
        if (!el) {
          el = document.createElement('meta');
          el.setAttribute(attr, name);
          document.head.appendChild(el);
        }
        el.setAttribute('content', content);
      };
      
      const cleanDesc = cleanStoryText(eventDetails.story);
      const desc = cleanDesc ? cleanDesc.substring(0, 150) + '...' : 'Venha celebrar conosco!';
      
      setMeta('description', desc);
      setMeta('og:title', eventDetails.title, true);
      setMeta('og:description', desc, true);
      setMeta('og:image', eventDetails.coverImage, true);
      setMeta('twitter:card', 'summary_large_image');
      setMeta('twitter:title', eventDetails.title);
      setMeta('twitter:description', desc);
      setMeta('twitter:image', eventDetails.coverImage);
      
      // JSON-LD
      let script = document.querySelector('#jsonld-event') as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement('script') as HTMLScriptElement;
        script.id = 'jsonld-event';
        script.type = 'application/ld+json';
        document.head.appendChild(script);
      }
      
      const jsonLd = {
        "@context": "https://schema.org",
        "@type": "Event",
        "name": eventDetails.title,
        "description": desc,
        "startDate": eventDetails.date,
        "location": {
          "@type": "Place",
          "name": eventDetails.location.name,
          "address": {
            "@type": "PostalAddress",
            "streetAddress": eventDetails.location.address,
            "addressLocality": eventDetails.location.city,
            "addressRegion": eventDetails.location.state
          }
        },
        "image": eventDetails.coverImage,
        "url": window.location.href
      };
      script.textContent = JSON.stringify(jsonLd);
    }
  }, [eventDetails]);

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center" style={themeStyle}>
        <Loader2 className="w-12 h-12 theme-text animate-spin mb-4" />
        <p className="text-slate-600 font-medium">Carregando evento...</p>
      </div>
    );
  }

  if (isNotFound) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 text-center" style={themeStyle}>
        <h1 className="text-4xl font-serif text-slate-800 mb-4">Evento não encontrado</h1>
        <p className="text-lg text-slate-600 mb-8 max-w-md">Não conseguimos encontrar a página deste evento. Verifique se o link está correto.</p>
        <a href="/" className="px-8 py-3 theme-bg theme-bg-hover text-white font-medium rounded-full shadow-lg transition-colors hover:-translate-y-1">
          Crie seu próprio site de evento
        </a>
      </div>
    );
  }

  if (!eventDetails.title) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 text-center" style={themeStyle}>
        <h1 className="text-3xl font-serif text-slate-800 mb-4">Página em construção</h1>
        <p className="text-lg text-slate-600 max-w-md">O anfitrião ainda está configurando os detalhes deste evento. Volte em breve!</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-800" style={themeStyle}>
      
      {/* Toast notification when changing section */}
      <AnimatePresence>
        {navNotification && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-20 left-1/2 -translate-x-1/2 z-50 theme-bg text-white px-5 py-2.5 rounded-full shadow-lg text-sm font-medium flex items-center gap-2 pointer-events-none"
          >
            <Sparkles className="w-4 h-4" />
            <span>Navegando para: {navNotification}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Navigation Navbar */}
      <nav className="fixed top-0 left-0 right-0 bg-white/95 backdrop-blur-md z-50 shadow-xs border-b theme-border transition-all duration-300">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <button 
            type="button"
            className="font-serif text-2xl font-bold theme-text transition-colors tracking-wide text-left truncate max-w-[240px] sm:max-w-xs cursor-pointer"
            style={sectionFontStyles.title}
            onClick={() => scrollToSection('home', 'Início')}
          >
            {eventDetails.title}
          </button>
          
          <div className="hidden md:flex items-center gap-6">
            {navLinks.map(link => {
              const isActive = activeNavSection === link.id;
              return (
                <button 
                  key={link.id} 
                  onClick={() => scrollToSection(link.id, link.label)}
                  className={`relative text-sm font-medium transition-colors py-1 cursor-pointer ${
                    isActive 
                      ? 'theme-text font-semibold' 
                      : 'text-slate-600 theme-text-hover'
                  }`}
                >
                  {link.label}
                  {isActive && (
                    <motion.div 
                      layoutId="nav-active-pill" 
                      className="absolute -bottom-1 left-0 right-0 h-0.5 theme-bg rounded-full" 
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 md:hidden">
            {/* Active section indicator badge on mobile */}
            <span className="text-xs px-2.5 py-1 rounded-full theme-soft-bg theme-text font-medium border theme-border capitalize">
              {navLinks.find(l => l.id === activeNavSection)?.label || 'Início'}
            </span>

            <button 
              className="p-2 text-slate-700 theme-text-hover rounded-lg transition-colors" 
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              aria-label="Abrir menu"
            >
              {isMobileMenuOpen ? <X className="w-6 h-6 theme-text" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
        
        {/* Retractable Mobile Menu */}
        <AnimatePresence>
          {isMobileMenuOpen && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: 'easeInOut' }}
              className="md:hidden bg-white/98 backdrop-blur-lg border-b theme-border shadow-xl overflow-hidden"
            >
              <div className="flex flex-col px-4 py-3 gap-1">
                {navLinks.map(link => {
                  const isActive = activeNavSection === link.id;
                  return (
                    <button 
                      key={link.id} 
                      onClick={() => scrollToSection(link.id, link.label)}
                      className={`flex items-center justify-between text-left text-sm py-3 px-3 rounded-xl font-medium transition-all ${
                        isActive 
                          ? 'theme-bg text-white shadow-sm' 
                          : 'text-slate-700 theme-soft-hover theme-text-hover'
                      }`}
                    >
                      <span>{link.label}</span>
                      {isActive && <Check className="w-4 h-4 text-white" />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </nav>

      {/* Hero Section */}
      <section id="home" className="relative h-screen min-h-[600px] flex items-center justify-center overflow-hidden pt-16 scroll-mt-16">
        <div className="absolute inset-0 z-0">
          {eventDetails.coverMediaType === 'video' && eventDetails.coverVideoUrl ? (
            <video 
              src={eventDetails.coverVideoUrl} 
              poster={eventDetails.coverImage}
              className="w-full h-full object-cover object-center"
              autoPlay muted loop playsInline
            />
          ) : (
            <img 
              src={eventDetails.coverImage} 
              alt="Hero cover" 
              className="w-full h-full object-cover object-center"
            />
          )}
          <div className="absolute inset-0 bg-linear-to-t from-slate-950/80 via-slate-950/40 to-slate-950/40" />
        </div>
        
        <div className="relative z-10 text-center px-4 max-w-4xl mx-auto">
          <p className="theme-text-light uppercase tracking-[0.35em] mb-4 text-xs md:text-sm font-semibold drop-shadow-md">
            Você está convidado
          </p>
          <h1
            className="text-5xl md:text-7xl lg:text-8xl font-serif text-white mb-6 drop-shadow-2xl tracking-wide leading-tight"
            style={sectionFontStyles.title}
          >
            {eventDetails.title}
          </h1>
          <div className="h-0.5 w-32 theme-bg mx-auto mb-6 rounded-full theme-shadow" />
          <p className="text-xl md:text-2xl text-white/95 mb-8 font-light drop-shadow-md">
            {(() => {
              const parsed = parseEventDate(eventDetails.date);
              return parsed
                ? new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'long', year: 'numeric' }).format(parsed)
                : 'Data a definir';
            })()}
          </p>
          
          <CountdownTimer targetDate={eventDetails.date} />

          <div className="mt-8 flex justify-center gap-4">
            <button 
              onClick={() => scrollToSection('rsvp', 'Confirmação de Presença')}
              className="px-8 py-3.5 theme-bg theme-bg-hover text-white font-medium rounded-full theme-shadow transition-all transform hover:-translate-y-0.5 cursor-pointer text-sm md:text-base"
            >
              Confirmar Presença
            </button>
            <button 
              onClick={() => scrollToSection('gifts', 'Lista de Presentes')}
              className="px-8 py-3.5 bg-white/20 hover:bg-white/30 text-white backdrop-blur-md font-medium rounded-full transition-all border border-white/30 cursor-pointer text-sm md:text-base"
            >
              Lista de Presentes
            </button>
          </div>
        </div>
      </section>

      {/* About Section */}
      <motion.section 
        id="about" 
        className="py-24 px-4 bg-white scroll-mt-16"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-100px" }}
        variants={fadeUpVariant}
      >
        <div className="max-w-3xl mx-auto text-center">
          {isWedding ? (
            <Heart className="w-10 h-10 mx-auto theme-text mb-6 drop-shadow-sm" />
          ) : (
            <Cake className="w-10 h-10 mx-auto theme-text mb-6 drop-shadow-sm" />
          )}
          <h2
            className="text-4xl md:text-5xl font-serif mb-6 text-slate-800 tracking-wide"
            style={sectionFontStyles.storyTitle}
          >
            {isWedding ? 'Nossa História' : 'Minha História'}
          </h2>
          <div className="h-1 w-16 theme-bg mx-auto mb-8 rounded-full" />
          <p
            className="text-lg md:text-xl text-slate-600 leading-relaxed mb-12 font-light"
            style={sectionFontStyles.storyBody}
          >
            {cleanStoryText(eventDetails.story) || 'Sejam muito bem-vindos ao nosso evento! Preparamos tudo com muito amor para compartilharmos momentos inesquecíveis juntos.'}
          </p>
        </div>
      </motion.section>

      {/* Grand Photo Gallery Section (Cover-dimension prominence, no cropped photos) */}
      {sortedGallery.length > 0 && (
        <motion.section 
          id="gallery" 
          className="py-24 px-4 bg-slate-50 border-t theme-border scroll-mt-16"
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-100px" }}
          variants={fadeUpVariant}
        >
          <div className="max-w-6xl mx-auto">
            <div className="text-center mb-10">
              <h2
                className="text-4xl md:text-5xl font-serif mb-4 text-slate-800 tracking-wide"
                style={sectionFontStyles.gallery}
              >
                Galeria de Fotos
              </h2>
              <div className="h-1 w-16 theme-bg mx-auto mb-4 rounded-full" />
              <p className="text-slate-600 max-w-lg mx-auto text-sm md:text-base">
                Momentos especiais registrados para celebrar com quem amamos.
              </p>
            </div>
            
            {/* Grand Showcase Stage (Close to cover dimension, photos uncropped) */}
            <div className="relative rounded-3xl overflow-hidden shadow-2xl bg-slate-950 border border-slate-800/80 mb-6 group">
              {/* Cinematic ambient reflection in background */}
              {currentPhoto && (
                <div 
                  className="absolute inset-0 bg-cover bg-center blur-3xl opacity-35 scale-110 pointer-events-none transition-all duration-700"
                  style={{ backgroundImage: `url(${currentPhoto.url})` }}
                />
              )}

              {/* Foreground Showcase Box with generous height matching cover level */}
              <div className="relative z-10 w-full min-h-[460px] sm:min-h-[560px] md:min-h-[660px] lg:min-h-[720px] max-h-[82vh] flex items-center justify-center p-4 sm:p-8">
                {currentPhoto && (
                  <img 
                    src={currentPhoto.url} 
                    alt={currentPhoto.caption || 'Foto em destaque'} 
                    className="max-h-[60vh] sm:max-h-[70vh] md:max-h-[74vh] max-w-full w-auto object-contain rounded-2xl drop-shadow-2xl transition-all duration-500 cursor-zoom-in"
                    onClick={() => setIsLightboxOpen(true)}
                  />
                )}

                {/* Left Arrow */}
                {sortedGallery.length > 1 && (
                  <button 
                    onClick={prevPhoto} 
                    aria-label="Foto anterior"
                    className="absolute left-3 md:left-6 top-1/2 -translate-y-1/2 z-20 p-3 bg-white/90 theme-hover-solid text-slate-800 rounded-full shadow-xl transition-all duration-300 backdrop-blur-md cursor-pointer hover:scale-110"
                  >
                    <ChevronLeft className="w-6 h-6" />
                  </button>
                )}

                {/* Right Arrow */}
                {sortedGallery.length > 1 && (
                  <button 
                    onClick={nextPhoto} 
                    aria-label="Próxima foto"
                    className="absolute right-3 md:right-6 top-1/2 -translate-y-1/2 z-20 p-3 bg-white/90 theme-hover-solid text-slate-800 rounded-full shadow-xl transition-all duration-300 backdrop-blur-md cursor-pointer hover:scale-110"
                  >
                    <ChevronRight className="w-6 h-6" />
                  </button>
                )}

                {/* Top overlay controls */}
                <div className="absolute top-4 right-4 z-20 flex items-center gap-2">
                  <span className="bg-black/60 backdrop-blur-md text-white text-xs font-semibold px-3 py-1.5 rounded-full border border-white/10">
                    {activePhotoIndex + 1} / {sortedGallery.length}
                  </span>
                  <button
                    onClick={() => setIsLightboxOpen(true)}
                    className="p-2 bg-black/60 theme-hover-solid text-white rounded-full backdrop-blur-md transition-colors border border-white/10 cursor-pointer"
                    title="Ver em tela cheia"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Bottom caption bar */}
                {currentPhoto?.caption && (
                  <div className="absolute bottom-4 inset-x-4 md:inset-x-12 z-20 bg-slate-900/80 backdrop-blur-md border border-white/10 rounded-xl px-5 py-3 text-center">
                    <p className="text-white text-sm md:text-base font-medium">{currentPhoto.caption}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Thumbnail Navigation Strip */}
            {sortedGallery.length > 1 && (
              <div 
                ref={thumbnailsRef} 
                className="flex items-center gap-3 overflow-x-auto py-3 px-2 no-scrollbar scroll-smooth"
              >
                {sortedGallery.map((img, idx) => {
                  const isCurrent = idx === activePhotoIndex;
                  return (
                    <button
                      key={img.id}
                      onClick={() => setActivePhotoIndex(idx)}
                      className={`relative shrink-0 rounded-xl overflow-hidden h-20 w-24 sm:h-24 sm:w-32 transition-all duration-300 cursor-pointer bg-slate-900 ${
                        isCurrent 
                          ? 'ring-3 theme-ring-primary scale-105 theme-shadow opacity-100' 
                          : 'opacity-60 hover:opacity-100 hover:scale-102'
                      }`}
                    >
                      <img 
                        src={img.url} 
                        alt={img.caption || `Miniatura ${idx + 1}`} 
                        className="w-full h-full object-contain p-1"
                        loading="lazy"
                        decoding="async"
                      />
                      {isCurrent && (
                        <div className="absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full theme-bg ring-2 ring-white" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </motion.section>
      )}

      {/* Fullscreen Lightbox Modal (Uncropped, Maximum resolution) */}
      <AnimatePresence>
        {isLightboxOpen && currentPhoto && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/95 backdrop-blur-xl flex flex-col items-center justify-between p-4 md:p-8"
          >
            {/* Top Bar */}
            <div className="w-full flex items-center justify-between text-white z-10">
              <span className="text-sm font-medium text-white/80">
                {currentPhoto.caption || 'Foto em destaque'} ({activePhotoIndex + 1} de {sortedGallery.length})
              </span>
              <button
                onClick={() => setIsLightboxOpen(false)}
                className="p-2.5 bg-white/10 theme-hover-solid text-white rounded-full transition-colors cursor-pointer"
                aria-label="Fechar"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            {/* Center uncropped photo */}
            <div className="relative flex-1 w-full flex items-center justify-center my-4">
              <img 
                src={currentPhoto.url} 
                alt={currentPhoto.caption || 'Foto em tela cheia'} 
                className="max-h-[82vh] max-w-[95vw] w-auto h-auto object-contain drop-shadow-2xl rounded-lg"
              />

              {sortedGallery.length > 1 && (
                <>
                  <button
                    onClick={prevPhoto}
                    className="absolute left-2 md:left-6 top-1/2 -translate-y-1/2 p-3 bg-white/20 theme-hover-solid text-white rounded-full transition-colors backdrop-blur-md cursor-pointer"
                  >
                    <ChevronLeft className="w-8 h-8" />
                  </button>
                  <button
                    onClick={nextPhoto}
                    className="absolute right-2 md:right-6 top-1/2 -translate-y-1/2 p-3 bg-white/20 theme-hover-solid text-white rounded-full transition-colors backdrop-blur-md cursor-pointer"
                  >
                    <ChevronRight className="w-8 h-8" />
                  </button>
                </>
              )}
            </div>

            {/* Bottom thumbnail selector */}
            <div className="flex gap-2 max-w-full overflow-x-auto py-2 no-scrollbar">
              {sortedGallery.map((img, idx) => (
                <button
                  key={img.id}
                  onClick={() => setActivePhotoIndex(idx)}
                  className={`h-14 w-18 rounded-lg overflow-hidden shrink-0 border-2 transition-all ${
                    idx === activePhotoIndex ? 'theme-border-primary scale-105' : 'border-transparent opacity-50 hover:opacity-80'
                  }`}
                >
                  <img src={img.url} alt="" className="w-full h-full object-contain bg-slate-900" loading="lazy" decoding="async" />
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Location Section */}
      <motion.section 
        id="location" 
        className="py-24 px-4 bg-white scroll-mt-16"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-100px" }}
        variants={fadeUpVariant}
      >
        <div className="max-w-4xl mx-auto text-center">
          <MapPin className="w-10 h-10 mx-auto theme-text mb-6 drop-shadow-sm" />
          <h2
            className="text-4xl md:text-5xl font-serif mb-4 text-slate-800 tracking-wide"
            style={sectionFontStyles.location}
          >
            Localização
          </h2>
          <div className="h-1 w-16 theme-bg mx-auto mb-6 rounded-full" />
          <div className="text-xl text-slate-700 mb-2 font-medium">{eventDetails.location.name}</div>
          <p className="text-slate-600 mb-8 max-w-xl mx-auto font-light">
            {eventDetails.location.address}, {eventDetails.location.city} - {eventDetails.location.state}
          </p>
          
          <div className="aspect-video w-full rounded-2xl overflow-hidden shadow-lg mb-8 bg-slate-200 border border-slate-100">
            {eventDetails.location.mapsLink ? (
              <iframe 
                src={eventDetails.location.mapsLink.includes('iframe') ? 
                  (eventDetails.location.mapsLink.match(/src="([^"]+)"/)?.[1] || eventDetails.location.mapsLink) 
                  : (eventDetails.location.mapsLink.includes('/embed') ? eventDetails.location.mapsLink : `https://maps.google.com/maps?q=${encodeURIComponent(eventDetails.location.name + ' ' + eventDetails.location.address + ' ' + eventDetails.location.city)}&t=&z=15&ie=UTF8&iwloc=&output=embed`)} 
                width="100%" 
                height="100%" 
                style={{ border: 0 }} 
                allowFullScreen={false} 
                loading="lazy" 
                referrerPolicy="no-referrer-when-downgrade"
              ></iframe>
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400">
                Mapa não configurado
              </div>
            )}
          </div>
          
          {eventDetails.location.mapsLink && (
            <a 
              href={eventDetails.location.mapsLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 theme-bg theme-bg-hover text-white px-8 py-3.5 rounded-full font-medium transition-all theme-shadow hover:-translate-y-0.5"
            >
              <Navigation className="w-4 h-4" />
              Abrir no Waze / Maps
            </a>
          )}
        </div>
      </motion.section>

      {/* RSVP Section */}
      <motion.section 
        id="rsvp" 
        className="py-24 px-4 bg-slate-50 border-y theme-border scroll-mt-16"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-100px" }}
        variants={fadeUpVariant}
      >
        <div className="max-w-lg mx-auto" ref={rsvpContainerRef}>
          <div className="text-center mb-8">
            <h2
              className="text-4xl md:text-5xl font-serif mb-4 text-slate-800 tracking-wide"
              style={sectionFontStyles.rsvp}
            >
              Confirme sua Presença
            </h2>
            <div className="h-1 w-16 theme-bg mx-auto mb-4 rounded-full" />
            <p className="text-slate-600 font-light text-sm md:text-base">
              Digite as primeiras letras do seu nome para encontrar sua confirmação.
            </p>
          </div>

          <div className="bg-white p-6 md:p-8 rounded-3xl shadow-lg border theme-border relative">
            <form onSubmit={handleRsvpSubmit} className="space-y-4">
              <div className="relative">
                <label className="block text-sm font-semibold text-slate-700 mb-1.5 flex items-center justify-between">
                  <span>Seu Nome ou Código</span>
                  {selectedGuest && (
                    <button
                      type="button"
                      onClick={() => { setSelectedGuest(null); setRsvpQuery(''); }}
                      className="text-xs theme-text hover:underline font-normal cursor-pointer"
                    >
                      Trocar convidado
                    </button>
                  )}
                </label>

                <div className="relative">
                  <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input 
                    type="text" 
                    required 
                    value={rsvpQuery} 
                    onChange={e => {
                      setRsvpQuery(e.target.value);
                      setIsDropdownOpen(true);
                      if (selectedGuest && e.target.value !== selectedGuest.name) {
                        setSelectedGuest(null);
                      }
                    }} 
                    onFocus={() => {
                      if (rsvpQuery.trim().length > 0) setIsDropdownOpen(true);
                    }}
                    className="w-full pl-11 pr-10 py-3.5 border border-slate-300 rounded-xl theme-focus focus:outline-none text-slate-800 text-sm md:text-base transition-all bg-white" 
                    placeholder="Digite seu nome (ex: Maria...)" 
                    autoComplete="off"
                  />
                  {rsvpQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setRsvpQuery('');
                        setSelectedGuest(null);
                        setIsDropdownOpen(false);
                      }}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 rounded-full cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Floating Auto-complete Dropdown */}
                <AnimatePresence>
                  {isDropdownOpen && rsvpQuery.trim().length > 0 && !selectedGuest && (
                    <motion.div 
                      initial={{ opacity: 0, y: -8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      className="absolute z-50 left-0 right-0 mt-1.5 bg-white rounded-2xl shadow-xl border theme-border max-h-72 overflow-y-auto divide-y divide-slate-100"
                    >
                      {rsvpSuggestions.length > 0 ? (
                        <>
                          <div className="p-2 text-[11px] font-semibold text-slate-400 uppercase tracking-wider bg-slate-50/70">
                            Sugestões encontradas ({rsvpSuggestions.length})
                          </div>
                          {rsvpSuggestions.map(g => (
                            <button
                              key={g.id}
                              type="button"
                              onClick={() => handleSelectGuest(g)}
                              className="w-full p-3.5 text-left theme-soft-hover theme-group-bg-hover theme-group-text-hover transition-colors flex items-center justify-between gap-3 cursor-pointer group"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <span className="w-8 h-8 rounded-full theme-soft-strong-bg theme-text theme-group-target flex items-center justify-center font-bold text-xs shrink-0 transition-colors">
                                  {g.name.charAt(0).toUpperCase()}
                                </span>
                                <div className="truncate">
                                  <p className="text-sm font-semibold text-slate-800 truncate theme-group-text-target transition-colors">
                                    {g.name}
                                  </p>
                                  {g.confirmationCode && (
                                    <p className="text-[11px] text-slate-400">Cód: {g.confirmationCode}</p>
                                  )}
                                </div>
                              </div>
                              <span className={`text-[11px] font-medium px-2.5 py-1 rounded-full shrink-0 ${
                                g.status === 'Confirmado' ? 'bg-emerald-100 text-emerald-800' :
                                g.status === 'Não vai' ? 'bg-slate-100 text-slate-600' :
                                'bg-amber-100 text-amber-800'
                              }`}>
                                {g.status === 'Confirmado' ? 'Já Confirmado' : g.status === 'Não vai' ? 'Não Comparecerá' : 'Pendente'}
                              </span>
                            </button>
                          ))}
                        </>
                      ) : null}

                      {rsvpSuggestions.length === 0 && (
                        <div className="p-4 text-center bg-slate-50/90">
                          <AlertCircle className="w-5 h-5 text-amber-500 mx-auto mb-1.5" />
                          <p className="text-xs font-semibold text-slate-700">Nome não encontrado na lista de convidados</p>
                          <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                            Verifique a digitação ou consulte os anfitriões para confirmar seu convite.
                          </p>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>

              {/* Selected Guest Card */}
              {selectedGuest && (
                <motion.div 
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="p-4 theme-soft-bg rounded-2xl border theme-border space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 theme-text" />
                      <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">Convidado Selecionado</span>
                    </div>
                    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                      selectedGuest.status === 'Confirmado' ? 'bg-emerald-100 text-emerald-800' :
                      selectedGuest.status === 'Não vai' ? 'bg-slate-200 text-slate-700' :
                      'bg-amber-100 text-amber-800'
                    }`}>
                      {selectedGuest.status}
                    </span>
                  </div>

                  <p className="text-base font-bold text-slate-800">
                    {selectedGuest.name}
                  </p>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      disabled={isSubmittingRsvp}
                      onClick={() => handleConfirmRsvp(selectedGuest, 'Confirmado')}
                      className="py-3 px-3 theme-bg theme-bg-hover text-white rounded-xl text-xs font-bold transition-all theme-shadow-sm flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <Check className="w-4 h-4" />
                      <span>Confirmar Presença 🎉</span>
                    </button>
                    <button
                      type="button"
                      disabled={isSubmittingRsvp}
                      onClick={() => handleConfirmRsvp(selectedGuest, 'Não vai')}
                      className="py-3 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <UserX className="w-4 h-4 text-slate-500" />
                      <span>Não poderei ir</span>
                    </button>
                  </div>
                </motion.div>
              )}

              {/* Success Notification */}
              {rsvpStatus === 'success' && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-emerald-900 text-sm font-medium bg-emerald-50 p-4 rounded-2xl border border-emerald-200 flex items-start gap-3 shadow-xs"
                >
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Presença confirmada com sucesso! 🎉</p>
                    <p className="text-xs text-emerald-700 mt-0.5">
                      {confirmedGuestName ? `Obrigado, ${confirmedGuestName}! ` : ''}Mal podemos esperar para celebrar juntos esse dia inesquecível!
                    </p>
                  </div>
                </motion.div>
              )}

              {/* Declined Notification */}
              {rsvpStatus === 'declined' && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-slate-800 text-sm font-medium bg-slate-100 p-4 rounded-2xl border border-slate-200 flex items-start gap-3 shadow-xs"
                >
                  <AlertCircle className="w-5 h-5 text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Resposta registrada</p>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Sentiremos sua falta! Obrigado por nos avisar com antecedência.
                    </p>
                  </div>
                </motion.div>
              )}

              {/* Not Found Notification */}
              {rsvpStatus === 'not_found' && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="text-amber-900 text-sm font-medium bg-amber-50 p-4 rounded-2xl border border-amber-200 flex items-start gap-3 shadow-xs"
                >
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Convidado não encontrado</p>
                    <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                      Seu nome não foi localizado na lista oficial de convidados deste evento. Por favor, verifique a escrita do seu nome ou consulte os anfitriões para receber seu convite.
                    </p>
                  </div>
                </motion.div>
              )}

              {/* Main Submit Button (when no specific card is selected) */}
              {!selectedGuest && (
                <button 
                  type="submit" 
                  disabled={isSubmittingRsvp || !rsvpQuery.trim()}
                  className="w-full theme-bg theme-bg-hover text-white py-3.5 rounded-xl font-semibold transition-all theme-shadow-sm hover:-translate-y-0.5 cursor-pointer disabled:opacity-50 text-sm flex items-center justify-center gap-2"
                >
                  {isSubmittingRsvp ? (
                    <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Confirmar Presença</span>
                    </>
                  )}
                </button>
              )}
            </form>
          </div>
        </div>
      </motion.section>

      {/* Gifts Section */}
      <motion.section 
        id="gifts" 
        className="py-24 px-4 bg-white scroll-mt-16"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-100px" }}
        variants={fadeUpVariant}
      >
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <GiftIcon className="w-10 h-10 mx-auto theme-text mb-6 drop-shadow-sm" />
            <h2
              className="text-4xl md:text-5xl font-serif mb-4 text-slate-800 tracking-wide"
              style={sectionFontStyles.gifts}
            >
              Lista de Presentes
            </h2>
            <div className="h-1 w-16 theme-bg mx-auto mb-4 rounded-full" />
            <p className="text-slate-600 max-w-2xl mx-auto font-light">
              A sua presença é o {isWedding ? 'nosso' : 'meu'} maior presente! Mas se desejar presentear, criamos esta lista com muito carinho.
            </p>
          </div>

          {gifts.length === 0 ? (
            <div className="text-center text-slate-500 py-12 theme-soft-bg rounded-2xl border theme-border">
              Nenhum presente cadastrado no momento.
            </div>
          ) : (
            <div className="relative group/carousel">
              {gifts.length > 3 && (
                <>
                  <button onClick={() => scrollCarousel(giftsRef, 'left')} className="absolute -left-3 top-1/2 -translate-y-1/2 z-10 p-3 bg-white/90 theme-hover-solid backdrop-blur rounded-full shadow-lg text-slate-800 transition-all cursor-pointer hidden md:flex items-center justify-center">
                    <ChevronLeft className="w-6 h-6" />
                  </button>
                  <button onClick={() => scrollCarousel(giftsRef, 'right')} className="absolute -right-3 top-1/2 -translate-y-1/2 z-10 p-3 bg-white/90 theme-hover-solid backdrop-blur rounded-full shadow-lg text-slate-800 transition-all cursor-pointer hidden md:flex items-center justify-center">
                    <ChevronRight className="w-6 h-6" />
                  </button>
                </>
              )}

              <div ref={giftsRef} className="flex overflow-x-auto snap-x snap-mandatory gap-6 py-4 no-scrollbar scroll-smooth">
                {gifts.map((gift) => {
                  const now = new Date();
                  const activeReservationsCount = (reservations || []).filter(r => 
                    r.giftId === gift.id && r.status === 'reserved' && new Date(r.expiresAt) > now
                  ).length;

                  const hasLimitedQty = gift.quantity !== undefined && gift.quantity !== null;
                  const currentQuantity = hasLimitedQty ? gift.quantity : undefined;
                  const remainingQuantity = currentQuantity !== undefined ? Math.max(0, currentQuantity - activeReservationsCount) : undefined;
                  const isSoldOut = currentQuantity !== undefined && currentQuantity <= 0;
                  const isReserved = !isSoldOut && remainingQuantity !== undefined && remainingQuantity <= 0;
                  const isDisabled = isSoldOut || isReserved;

                  return (
                    <div 
                      key={gift.id} 
                      className={`bg-white rounded-3xl overflow-hidden shadow-sm hover:shadow-xl border theme-border flex flex-col transition-all duration-300 w-72 md:w-80 shrink-0 snap-start ${
                        isDisabled ? 'opacity-70' : ''
                      }`}
                    >
                      <div className="h-52 w-full bg-slate-100 overflow-hidden relative">
                        <img 
                          src={gift.imageUrl} 
                          alt={gift.title} 
                          className="w-full h-full object-cover transition-transform duration-500 hover:scale-105" 
                          loading="lazy"
                          decoding="async"
                        />
                        {isReserved && (
                          <div className="absolute top-3 right-3 bg-amber-500/95 text-white text-xs font-semibold px-2.5 py-1 rounded-full shadow-md flex items-center gap-1 backdrop-blur-xs">
                            <Clock className="w-3 h-3" />
                            <span>Reservado (Pix)</span>
                          </div>
                        )}
                        {isSoldOut && (
                          <div className="absolute top-3 right-3 bg-slate-800/80 text-white text-xs font-medium px-2.5 py-1 rounded-full shadow-md backdrop-blur-xs">
                            Esgotado
                          </div>
                        )}
                      </div>
                      <div className="p-6 flex flex-col flex-1">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          {gift.category ? (
                            <span className="text-xs font-semibold theme-text uppercase tracking-wider">
                              {gift.category}
                            </span>
                          ) : <span />}
                          
                          {remainingQuantity !== undefined && (
                            <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${
                              isReserved ? 'bg-amber-100 text-amber-800' :
                              isSoldOut ? 'bg-slate-100 text-slate-500' :
                              'theme-soft-bg theme-text border theme-border'
                            }`}>
                              {isReserved ? 'Trava Pix ativa' : isSoldOut ? '0 un.' : `${remainingQuantity} disponível`}
                            </span>
                          )}
                        </div>

                        <h3 className="font-semibold text-lg text-slate-800 mb-2 line-clamp-1">
                          {gift.title}
                        </h3>
                        <p className="text-slate-500 text-sm mb-4 flex-1 line-clamp-2">{gift.description}</p>
                        
                        {isReserved && (
                          <p className="text-[11px] text-amber-700 bg-amber-50/80 p-2 rounded-lg border border-amber-200/60 mb-3 leading-tight flex items-start gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                            <span>Aguardando Pix (válido por 24h). Caso não seja pago, volta a ficar disponível!</span>
                          </p>
                        )}

                        <div className="flex items-center justify-between mt-auto pt-2 border-t border-slate-100 gap-2">
                          {Boolean(gift.allowCustomAmount) || Number(gift.price) <= 0 ? (
                            <div className="flex flex-col">
                              <span className="font-bold text-base theme-text leading-tight">Valor livre</span>
                              {Number(gift.price) > 0 && (
                                <span className="text-[11px] text-slate-400">Sug.: R$ {gift.price.toFixed(2)}</span>
                              )}
                            </div>
                          ) : (
                            <span className="font-bold text-lg theme-text">R$ {gift.price.toFixed(2)}</span>
                          )}
                          <button 
                            disabled={isDisabled}
                            onClick={() => setSelectedGift(gift)}
                            className={`px-5 py-2.5 rounded-full text-sm font-semibold transition-all cursor-pointer shrink-0 ${
                              isReserved 
                                ? 'bg-amber-100 text-amber-800 cursor-not-allowed border border-amber-200 shadow-none'
                                : isSoldOut
                                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed' 
                                  : 'theme-soft-bg theme-text theme-hover-solid shadow-xs'
                            }`}
                          >
                            {isReserved
                              ? 'Reservado'
                              : isSoldOut
                                ? 'Esgotado'
                                : (Boolean(gift.allowCustomAmount) || Number(gift.price) <= 0 ? 'Escolher valor' : 'Presentear')}
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </motion.section>

      {/* Message Board Section */}
      <motion.section 
        id="messages" 
        className="py-24 px-4 bg-slate-50 border-t theme-border scroll-mt-16"
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, margin: "-100px" }}
        variants={fadeUpVariant}
      >
        <div className="max-w-4xl mx-auto">
          <div className="text-center mb-12">
            <MessageSquare className="w-10 h-10 mx-auto theme-text mb-6 drop-shadow-sm" />
            <h2
              className="text-4xl md:text-5xl font-serif mb-4 text-slate-800 tracking-wide"
              style={sectionFontStyles.messages}
            >
              Mural de Recados
            </h2>
            <div className="h-1 w-16 theme-bg mx-auto mb-4 rounded-full" />
            <p className="text-slate-600 font-light">Deixe uma mensagem carinhosa para {isWedding ? 'nós' : 'mim'}!</p>
          </div>

          <div className="grid md:grid-cols-2 gap-8 items-start">
            {/* Form */}
            <form onSubmit={handleMessageSubmit} className="bg-white p-6 md:p-8 rounded-3xl shadow-sm border theme-border">
              <div className="mb-4">
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Seu Nome</label>
                <input 
                  type="text" 
                  required 
                  value={msgName}
                  onChange={e => setMsgName(e.target.value)}
                  className="w-full px-4 py-3 border border-slate-300 rounded-xl theme-focus focus:outline-none" 
                  placeholder="Nome e Sobrenome" 
                />
              </div>
              <div className="mb-5">
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Mensagem</label>
                <textarea 
                  required 
                  rows={4} 
                  value={msgContent}
                  onChange={e => setMsgContent(e.target.value)}
                  className="w-full px-4 py-3 border border-slate-300 rounded-xl theme-focus focus:outline-none resize-none" 
                  placeholder="Escreva sua mensagem com carinho..." 
                />
              </div>
              <button 
                type="submit" 
                className="w-full theme-bg theme-bg-hover text-white py-3.5 rounded-xl font-medium transition-all theme-shadow-sm hover:-translate-y-0.5 cursor-pointer"
              >
                Enviar Mensagem
              </button>
            </form>

            {/* Messages List */}
            <div className="space-y-4 max-h-[460px] overflow-y-auto pr-2 custom-scrollbar">
              {messages.length === 0 ? (
                <div className="text-center text-slate-500 py-12 bg-white rounded-3xl border theme-border">
                  Seja o primeiro a deixar um recado!
                </div>
              ) : messages.map(msg => (
                <div key={msg.id} className="bg-white p-5 rounded-2xl border theme-border shadow-xs">
                  <p className="text-slate-700 mb-3 italic">"{msg.content}"</p>
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-semibold theme-text">{msg.authorName}</span>
                    <span>
                      {msg.createdAt ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(new Date(msg.createdAt)) : ''}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </motion.section>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-400 py-10 text-center text-sm flex flex-col items-center gap-3">
        <p className="font-serif text-xl text-white tracking-wide" style={sectionFontStyles.title}>{eventDetails.title}</p>
        <p>&copy; {new Date().getFullYear()} CelebraBox. Feito com amor.</p>
        <a href="/admin" className="text-slate-400 theme-text-hover transition-colors underline underline-offset-4 text-xs">
          Acessar Painel do Anfitrião
        </a>
      </footer>

      {/* Modals */}
      <PaymentModal 
        gift={selectedGift} 
        isOpen={!!selectedGift} 
        onClose={() => setSelectedGift(null)} 
      />
    </div>
  );
}
