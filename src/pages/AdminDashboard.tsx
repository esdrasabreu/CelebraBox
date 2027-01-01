import React, { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { Users, Gift, Settings, LogOut, Download, FileText, DollarSign, CreditCard, QrCode, Plus, Edit, Trash2, LayoutDashboard, Image as ImageIcon, Clock, Receipt, UploadCloud, Menu, X, Check, ChevronRight, Sparkles, RefreshCw, AlertCircle, ShieldCheck, Palette, Type, RotateCcw } from 'lucide-react';
import { useAppContext } from '../lib/AppContext';
import { useAuth } from '../lib/AuthContext';
import { Gift as GiftType, Guest, GalleryImage, ScheduleItem, ExpenseItem, SectionFonts } from '../types';
import FileUpload from '../components/FileUpload';
import FontSelect from '../components/FontSelect';
import { uploadFile } from '../lib/storage';
import { supabase } from '../lib/supabase';
import { cleanStoryText } from '../lib/textUtils';
import { optimizeRemoteImage } from '../lib/imageOptimizer';
import { calculateGrossAmount } from '../lib/paymentFees';
import { formatDateTimeForInput, toLocalIsoWithOffset } from '../lib/dateUtils';
import { buildFinanceReportCsv } from '../lib/exportFinanceCsv';
import { generateFinanceAnalysisPdf, downloadFinancePdf } from '../lib/exportFinancePdf';
import { DEFAULT_THEME_COLOR, THEME_PALETTES, getResolvedTheme } from '../lib/theme';
import { SECTION_FONT_CONFIG } from '../lib/fonts';

export default function AdminDashboard() {
  const { host, logout } = useAuth();
  const { 
    eventDetails, setEventDetails,
    paymentSettings, setPaymentSettings,
    guests, addGuest, updateGuest, deleteGuest,
    gifts, addGift, updateGift, deleteGift,
    transactions, refreshTransactions, approveManualTransaction,
    reservations, refreshReservations, releaseReservation,
    gallery, addGalleryImage, updateGalleryImage, deleteGalleryImage,
    schedule, addScheduleItem, updateScheduleItem, deleteScheduleItem,
    expenses, addExpense, updateExpense, deleteExpense,
    resolvedHostId, isLoading
  } = useAppContext();
  
  const [activeTab, setActiveTab] = useState<'overview' | 'rsvp' | 'gifts-catalog' | 'finance' | 'payments-config' | 'settings' | 'gallery' | 'schedule' | 'expenses'>('overview');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const mainContentRef = React.useRef<HTMLElement>(null);

  const navTabs = [
    { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
    { id: 'rsvp', label: 'Convidados', icon: Users },
    { id: 'gifts-catalog', label: 'Lista de Presentes', icon: Gift },
    { id: 'gallery', label: 'Galeria de Fotos', icon: ImageIcon },
    { id: 'schedule', label: 'Cronograma', icon: Clock },
    { id: 'finance', label: 'Arrecadação', icon: DollarSign },
    { id: 'expenses', label: 'Gastos', icon: Receipt },
    { id: 'payments-config', label: 'Recebimentos', icon: QrCode },
    { id: 'settings', label: 'Configurações', icon: Settings },
  ] as const;

  const currentTab = navTabs.find(t => t.id === activeTab) || navTabs[0];
  const CurrentIcon = currentTab.icon;

  const handleSelectTab = (tabId: typeof activeTab) => {
    setActiveTab(tabId);
    setIsMobileMenuOpen(false);
    
    // Auto scroll directly to the content on mobile & desktop
    setTimeout(() => {
      const el = document.getElementById('admin-content-view');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (mainContentRef.current) {
        mainContentRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
  };

  // Mercado Pago Sync State
  const [isSyncingMP, setIsSyncingMP] = useState(false);
  const [approvingTxId, setApprovingTxId] = useState<string | null>(null);
  const [excludeTestsInCsv, setExcludeTestsInCsv] = useState(true);

  const handleSyncMercadoPago = async (silent = false) => {
    setIsSyncingMP(true);
    try {
      let sessionToken = '';
      if (supabase) {
        try {
          const { data } = await supabase.auth.getSession();
          if (data?.session?.access_token) {
            sessionToken = data.session.access_token;
          }
        } catch {
          // ignore
        }
      }

      const res = await fetch('/api/sync-mercadopago-payments', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          ...(sessionToken ? { 'Authorization': `Bearer ${sessionToken}` } : {})
        },
        body: JSON.stringify({ 
          hostId: resolvedHostId,
          gatewayAccessToken: paymentSettings.gatewayAccessToken || ''
        })
      });

      if (!res.ok) {
        const text = await res.text();
        let errMsg = 'Erro de conexão ao sincronizar Mercado Pago.';
        try {
          const parsed = JSON.parse(text);
          if (parsed.error || parsed.details) {
            errMsg = parsed.error || parsed.details;
          }
        } catch {
          // Response wasn't JSON
        }
        throw new Error(errMsg);
      }

      const data = await res.json();
      if (data.success) {
        await refreshTransactions(data.transactions);
        await refreshReservations();
        if (!silent) {
          toast.success(`Sincronização concluída! ${data.importedCount || 0} pagamento(s) aprovado(s) verificado(s).`);
        }
      } else if (!silent) {
        toast.error(data.error || 'Erro ao sincronizar com Mercado Pago.');
      }
    } catch (err: any) {
      console.warn("Mercado Pago sync error:", err);
      if (!silent) toast.error(err.message || 'Erro de conexão ao sincronizar Mercado Pago.');
    } finally {
      setIsSyncingMP(false);
    }
  };

  // Auto sync on mount
  useEffect(() => {
    if (resolvedHostId) {
      handleSyncMercadoPago(true);
    }
  }, [resolvedHostId]);

  // Auto sync guests to backend store for public RSVP availability (only after initial load completes)
  useEffect(() => {
    if (isLoading || !resolvedHostId || !guests || guests.length === 0) return;
    let cancelled = false;
    (async () => {
      let accessJwt: string | undefined;
      if (supabase) {
        try {
          const { data: { session } } = await supabase.auth.getSession();
          accessJwt = session?.access_token;
        } catch {}
      }
      if (cancelled) return;
      fetch('/api/guests/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(accessJwt ? { Authorization: `Bearer ${accessJwt}` } : {})
        },
        body: JSON.stringify({ hostId: resolvedHostId, guests })
      }).catch(() => {});
    })();
    return () => { cancelled = true; };
  }, [isLoading, resolvedHostId, guests]);

  // Financial calculations
  const approvedTransactions = transactions.filter(t => t.status === 'approved' || t.status === 'Concluído');
  const pendingManualPixTxs = transactions.filter(
    t =>
      (t.method === 'Pix Direto' || t.method?.toLowerCase().includes('pix direto')) &&
      (t.status === 'pending' || t.status === 'Pendente')
  );
  const totalArrecadado = approvedTransactions.reduce((acc, curr) => acc + curr.amount, 0);
  const totalPix = approvedTransactions.filter(t => t.method === 'PIX' || t.method?.toLowerCase().includes('pix')).reduce((acc, curr) => acc + curr.amount, 0);
  const totalCartao = approvedTransactions.filter(t => t.method?.toLowerCase().includes('cart') || t.method?.toLowerCase().includes('crédito') || t.method?.toLowerCase().includes('débito')).reduce((acc, curr) => acc + curr.amount, 0);
  const totalExpenses = expenses.reduce((acc, curr) => acc + curr.amount, 0);

  // GUESTS STATE
  const [guestForm, setGuestForm] = useState({ id: '', name: '', status: 'Pendente' as Guest['status'] });
  const [isEditingGuest, setIsEditingGuest] = useState(false);

  // GIFTS STATE
  const [giftForm, setGiftForm] = useState({ id: '', title: '', description: '', price: '', imageUrl: '', imageStoragePath: '', category: '', quantity: '', allowCustomAmount: false });
  const [isEditingGift, setIsEditingGift] = useState(false);

  // GALLERY STATE
  const [galleryForm, setGalleryForm] = useState({ id: '', url: '', storagePath: '', caption: '', order: 0 });
  const [isEditingGallery, setIsEditingGallery] = useState(false);
  const [isOptimizingGallery, setIsOptimizingGallery] = useState(false);
  const [optimizationProgress, setOptimizationProgress] = useState<{ current: number; total: number } | null>(null);

  // SCHEDULE STATE
  const [scheduleForm, setScheduleForm] = useState({ id: '', time: '', title: '', description: '' });
  const [isEditingSchedule, setIsEditingSchedule] = useState(false);

  // EXPENSES STATE
  const [expenseForm, setExpenseForm] = useState({ id: '', title: '', amount: '', date: '', status: 'Pendente' as ExpenseItem['status'] });
  const [isEditingExpense, setIsEditingExpense] = useState(false);

  // SETTINGS WIZARD STATE
  const [settingsStep, setSettingsStep] = useState(1);
  const [showAdvancedAddress, setShowAdvancedAddress] = useState(false);
  const [isSlugManual, setIsSlugManual] = useState(false);
  const [showManualSlug, setShowManualSlug] = useState(false);
  const [showAdvancedMaps, setShowAdvancedMaps] = useState(false);

  // SETTINGS STATE
  const [settingsForm, setSettingsForm] = useState({
    eventType: eventDetails.eventType,
    title: eventDetails.title,
    date: eventDetails.date,
    locationName: eventDetails.location.name,
    locationAddress: eventDetails.location.address,
    locationCity: eventDetails.location.city,
    locationState: eventDetails.location.state,
    locationMapsLink: eventDetails.location.mapsLink,
    slug: eventDetails.slug || '',
    coverMediaType: eventDetails.coverMediaType || 'image',
    coverVideoUrl: eventDetails.coverVideoUrl || '',
    story: cleanStoryText(eventDetails.story),
    coverImage: eventDetails.coverImage,
    themeColor: eventDetails.themeColor || DEFAULT_THEME_COLOR,
    sectionFonts: (eventDetails.sectionFonts || {}) as SectionFonts,
    gallerySubtitle: cleanStoryText(eventDetails.gallerySubtitle || ''),
    giftsSubtitle: cleanStoryText(eventDetails.giftsSubtitle || ''),
  });

  // PAYMENT SETTINGS STATE
  const [paymentForm, setPaymentForm] = useState({
    pixKeyType: paymentSettings.pixKeyType,
    pixKey: paymentSettings.pixKey,
    receiverName: paymentSettings.receiverName,
    city: paymentSettings.city,
    gatewayProvider: paymentSettings.gatewayProvider,
    gatewayPublicKey: paymentSettings.gatewayPublicKey,
    gatewayAccessToken: paymentSettings.gatewayAccessToken || '',
    gatewayEnvironment: paymentSettings.gatewayEnvironment,
    gatewayWebhookUrl: paymentSettings.gatewayWebhookUrl || '',
    passFeesToBuyer: paymentSettings.passFeesToBuyer !== false,
    pixFeePercent: paymentSettings.pixFeePercent ?? 0.99,
    cardFeePercent: paymentSettings.cardFeePercent ?? 4.98,
    enableManualPix: Boolean(paymentSettings.enableManualPix),
  });

  React.useEffect(() => {
    setSettingsForm({
      eventType: eventDetails.eventType,
      title: eventDetails.title,
      date: eventDetails.date,
      locationName: eventDetails.location.name,
      locationAddress: eventDetails.location.address,
      locationCity: eventDetails.location.city,
      locationState: eventDetails.location.state,
      locationMapsLink: eventDetails.location.mapsLink,
      slug: eventDetails.slug || '',
      coverMediaType: eventDetails.coverMediaType || 'image',
      coverVideoUrl: eventDetails.coverVideoUrl || '',
      story: cleanStoryText(eventDetails.story),
      coverImage: eventDetails.coverImage,
      themeColor: eventDetails.themeColor || DEFAULT_THEME_COLOR,
      sectionFonts: (eventDetails.sectionFonts || {}) as SectionFonts,
      gallerySubtitle: cleanStoryText(eventDetails.gallerySubtitle || ''),
      giftsSubtitle: cleanStoryText(eventDetails.giftsSubtitle || ''),
    });
  }, [eventDetails]);

  React.useEffect(() => {
    setPaymentForm({
      pixKeyType: paymentSettings.pixKeyType,
      pixKey: paymentSettings.pixKey,
      receiverName: paymentSettings.receiverName,
      city: paymentSettings.city,
      gatewayProvider: paymentSettings.gatewayProvider,
      gatewayPublicKey: paymentSettings.gatewayPublicKey,
      gatewayAccessToken: paymentSettings.gatewayAccessToken || '',
      gatewayEnvironment: paymentSettings.gatewayEnvironment,
      gatewayWebhookUrl: paymentSettings.gatewayWebhookUrl || '',
      passFeesToBuyer: paymentSettings.passFeesToBuyer !== false,
      pixFeePercent: paymentSettings.pixFeePercent ?? 0.99,
      cardFeePercent: paymentSettings.cardFeePercent ?? 4.98,
      enableManualPix: Boolean(paymentSettings.enableManualPix),
    });
  }, [paymentSettings]);

  const handleExportCSV = () => {
    const headers = ['Nome', 'Status'];
    const csvContent = [
      headers.join(','),
      ...guests.map(g => `"${g.name}",${g.status}`)
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'lista_convidados.csv';
    link.click();
  };

  const handleExportFinanceCSV = () => {
    const csvContent = buildFinanceReportCsv(guests, transactions, {
      excludeTests: excludeTestsInCsv,
      gifts
    });
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const slugPart = eventDetails?.slug ? `_${eventDetails.slug}` : '';
    link.href = url;
    link.download = `arrecadacao_convidados${slugPart}.csv`;
    link.rel = 'noopener noreferrer';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    toast.success('Planilha de arrecadação e convidados exportada!');
  };

  const handleExportFinancePDF = async () => {
    try {
      const pdf = generateFinanceAnalysisPdf({
        eventDetails,
        guests,
        transactions,
        expenses
      });
      const slugPart = eventDetails?.slug ? `_${eventDetails.slug}` : '';
      const filename = `relatorio_arrecadacao${slugPart}.pdf`;
      const result = await downloadFinancePdf(pdf, filename);
      if (result !== 'cancelled') {
        toast.success('Relatório analítico em PDF gerado com sucesso!');
      }
    } catch (err) {
      console.error('Erro ao gerar PDF:', err);
      toast.error('Não foi possível gerar o relatório PDF.');
    }
  };

  const handleGuestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestForm.name.trim()) return;

    if (isEditingGuest) {
      updateGuest(guestForm.id, { name: guestForm.name, status: guestForm.status });
    } else {
      addGuest({ name: guestForm.name, status: guestForm.status });
    }
    
    setGuestForm({ id: '', name: '', status: 'Pendente' });
    setIsEditingGuest(false);
  };

  const handleEditGuest = (guest: Guest) => {
    setGuestForm({ id: guest.id, name: guest.name, status: guest.status });
    setIsEditingGuest(true);
  };

  const handleGiftSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!giftForm.title || !giftForm.imageUrl) return;
    if (!giftForm.allowCustomAmount && (!giftForm.price || parseFloat(giftForm.price) <= 0)) {
      toast.error('Informe um valor válido para o presente ou marque a opção "Valor personalizado".');
      return;
    }

    const parsedPrice = giftForm.price ? parseFloat(giftForm.price) : 0;
    const payload = {
      title: giftForm.title,
      description: giftForm.description,
      price: Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : 0,
      imageUrl: giftForm.imageUrl,
      imageStoragePath: giftForm.imageStoragePath || undefined,
      category: giftForm.category || undefined,
      quantity: giftForm.quantity ? parseInt(giftForm.quantity) : undefined,
      allowCustomAmount: Boolean(giftForm.allowCustomAmount)
    };

    if (isEditingGift) {
      updateGift(giftForm.id, payload);
      toast.success('Presente atualizado!');
    } else {
      addGift(payload);
      toast.success('Presente adicionado à lista!');
    }
    
    setGiftForm({ id: '', title: '', description: '', price: '', imageUrl: '', imageStoragePath: '', category: '', quantity: '', allowCustomAmount: false });
    setIsEditingGift(false);
  };

  const handleEditGift = (g: GiftType) => {
    const isCustom = Boolean(g.allowCustomAmount) || Number(g.price) <= 0;
    setGiftForm({
      id: g.id,
      title: g.title,
      description: g.description,
      price: g.price > 0 ? g.price.toString() : '',
      imageUrl: g.imageUrl,
      imageStoragePath: g.imageStoragePath || '',
      category: g.category || '',
      quantity: g.quantity?.toString() || '',
      allowCustomAmount: isCustom
    });
    setIsEditingGift(true);
  };

  const handleGallerySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!galleryForm.url) return;
    if (isEditingGallery) {
      updateGalleryImage(galleryForm.id, { url: galleryForm.url, storagePath: galleryForm.storagePath, caption: galleryForm.caption, order: galleryForm.order });
    } else {
      addGalleryImage({ url: galleryForm.url, storagePath: galleryForm.storagePath, caption: galleryForm.caption, order: galleryForm.order });
    }
    setGalleryForm({ id: '', url: '', storagePath: '', caption: '', order: 0 });
    setIsEditingGallery(false);
  };

  const handleEditGallery = (i: GalleryImage) => {
    setGalleryForm({ id: i.id, url: i.url, storagePath: i.storagePath || '', caption: i.caption || '', order: i.order });
    setIsEditingGallery(true);
  };

  const handleMultiUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    toast.info(`Fazendo upload de ${files.length} arquivos...`);
    
    let successCount = 0;
    for (let i = 0; i < files.length; i++) {
      try {
        const file = files[i];
        const res = await uploadFile('event_assets', `hosts/${resolvedHostId}/gallery`, file);
        if (res) {
          addGalleryImage({ url: res.url, storagePath: res.path, caption: '', order: gallery.length + i });
          successCount++;
        }
      } catch (err) {
        console.error('Erro no upload', err);
      }
    }
    
    if (successCount > 0) {
      toast.success(`${successCount} fotos adicionadas à galeria!`);
    } else {
      toast.error('Erro ao fazer upload das fotos.');
    }
    
    if (e.target) e.target.value = '';
  };

  const handleBatchOptimizeGallery = async () => {
    if (gallery.length === 0) {
      toast.info('Não há fotos na galeria para otimizar.');
      return;
    }

    setIsOptimizingGallery(true);
    setOptimizationProgress({ current: 0, total: gallery.length });
    let optimizedCount = 0;
    let savedKBTotal = 0;

    try {
      for (let i = 0; i < gallery.length; i++) {
        const item = gallery[i];
        setOptimizationProgress({ current: i + 1, total: gallery.length });

        if (!item.url || !item.url.includes('supabase.co')) {
          continue;
        }

        try {
          let path = item.storagePath;
          if (!path) {
            const match = item.url.match(/event_assets\/(.+?)(\?.*)?$/);
            if (match) {
              path = decodeURIComponent(match[1]);
            }
          }

          if (!path) continue;

          const result = await optimizeRemoteImage(item.url);
          if (result && (result.originalSize - result.newSize) > 50 * 1024) {
            const { error: uploadErr } = await supabase.storage
              .from('event_assets')
              .upload(path, result.blob, {
                contentType: 'image/jpeg',
                cacheControl: '31536000',
                upsert: true
              });

            if (!uploadErr) {
              optimizedCount++;
              savedKBTotal += Math.round((result.originalSize - result.newSize) / 1024);
            } else {
              console.warn(`Erro ao re-enviar imagem otimizada ${path}:`, uploadErr);
            }
          }
        } catch (err) {
          console.error(`Erro ao otimizar foto ${item.id}:`, err);
        }
      }

      if (optimizedCount > 0) {
        const savedMB = (savedKBTotal / 1024).toFixed(1);
        toast.success(`Pronto! ${optimizedCount} fotos foram otimizadas. Economia de ~${savedMB} MB de transferência por visitante!`);
      } else {
        toast.info('Todas as fotos já estão otimizadas com tamanho reduzido!');
      }
    } catch (err: any) {
      console.error('Erro na otimização da galeria:', err);
      toast.error('Ocorreu um erro ao otimizar algumas fotos.');
    } finally {
      setIsOptimizingGallery(false);
      setOptimizationProgress(null);
    }
  };

  const handleScheduleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scheduleForm.time || !scheduleForm.title) return;
    if (isEditingSchedule) {
      updateScheduleItem(scheduleForm.id, { time: scheduleForm.time, title: scheduleForm.title, description: scheduleForm.description });
    } else {
      addScheduleItem({ time: scheduleForm.time, title: scheduleForm.title, description: scheduleForm.description });
    }
    setScheduleForm({ id: '', time: '', title: '', description: '' });
    setIsEditingSchedule(false);
  };

  const handleEditSchedule = (s: ScheduleItem) => {
    setScheduleForm({ id: s.id, time: s.time, title: s.title, description: s.description || '' });
    setIsEditingSchedule(true);
  };

  const handleExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!expenseForm.title || !expenseForm.amount || !expenseForm.date) return;
    const payload = {
      title: expenseForm.title,
      amount: parseFloat(expenseForm.amount),
      date: expenseForm.date,
      status: expenseForm.status
    };
    if (isEditingExpense) {
      updateExpense(expenseForm.id, payload);
    } else {
      addExpense(payload);
    }
    setExpenseForm({ id: '', title: '', amount: '', date: '', status: 'Pendente' });
    setIsEditingExpense(false);
  };

  const handleEditExpense = (e: ExpenseItem) => {
    setExpenseForm({ id: e.id, title: e.title, amount: e.amount.toString(), date: e.date, status: e.status });
    setIsEditingExpense(true);
  };

  const handleSettingsSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    console.log("Saving settings...");
    const updatedDetails = {
      ...eventDetails,
      eventType: settingsForm.eventType,
      title: settingsForm.title,
      date: settingsForm.date,
      slug: settingsForm.slug,
      coverMediaType: settingsForm.coverMediaType,
      coverVideoUrl: settingsForm.coverVideoUrl,
      location: {
        name: settingsForm.locationName,
        address: settingsForm.locationAddress,
        city: settingsForm.locationCity,
        state: settingsForm.locationState,
        mapsLink: settingsForm.locationMapsLink,
      },
      story: cleanStoryText(settingsForm.story),
      coverImage: settingsForm.coverImage,
      themeColor: settingsForm.themeColor || DEFAULT_THEME_COLOR,
      sectionFonts: settingsForm.sectionFonts || {},
      gallerySubtitle: cleanStoryText(settingsForm.gallerySubtitle || ''),
      giftsSubtitle: cleanStoryText(settingsForm.giftsSubtitle || ''),
    };
    try { 
      const result = await setEventDetails(updatedDetails); 
      if (result && (result.sectionFontsColumnMissing || result.sectionTextsColumnMissing)) {
        const missingMigrations: string[] = [];
        if (result.sectionFontsColumnMissing) missingMigrations.push('005_theme_and_fonts.sql');
        if (result.sectionTextsColumnMissing) missingMigrations.push('006_section_texts.sql');
        toast.warning(`Configurações salvas localmente! Para salvar no banco para todos os visitantes, execute no SQL Editor do Supabase: ${missingMigrations.join(' e ')}.`);
      } else {
        toast.success('Configurações salvas com sucesso!'); 
      }
    } catch(err) { 
      toast.error('Erro: ' + err); 
    }
  };

  const handlePaymentSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (paymentForm.enableManualPix && (!paymentForm.pixKey || !paymentForm.pixKey.trim())) {
      toast.error('Informe a Chave Pix para exibir o Pix Direto na lista de presentes.');
      return;
    }

    const newSettings = {
      ...paymentSettings,
      pixKeyType: paymentForm.pixKeyType as any,
      pixKey: (paymentForm.pixKey || '').trim(),
      receiverName: (paymentForm.receiverName || '').trim(),
      city: (paymentForm.city || '').trim(),
      gatewayProvider: paymentForm.gatewayProvider as any,
      gatewayPublicKey: paymentForm.gatewayPublicKey,
      gatewayAccessToken: paymentForm.gatewayAccessToken,
      gatewayEnvironment: paymentForm.gatewayEnvironment as any,
      gatewayWebhookUrl: paymentForm.gatewayWebhookUrl,
      passFeesToBuyer: Boolean(paymentForm.passFeesToBuyer),
      pixFeePercent: Number(paymentForm.pixFeePercent) || 0,
      cardFeePercent: Number(paymentForm.cardFeePercent) || 0,
      enableManualPix: Boolean(paymentForm.enableManualPix),
    };
    
    try {
      await setPaymentSettings(newSettings);
      toast.success('Configurações de pagamento salvas com sucesso!');
    } catch (err: any) {
      toast.error(err?.message || 'Erro ao salvar configurações de pagamento.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Mobile Sticky Navigation Header with Retractable Drawer */}
      <div className="md:hidden sticky top-0 z-40 bg-slate-900 border-b border-slate-800 shadow-md">
        <div className="px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-2 overflow-hidden">
            <div className="w-8 h-8 rounded-lg bg-[#ef007e] flex items-center justify-center text-white shrink-0 shadow-sm shadow-pink-500/30">
              <CurrentIcon className="w-4 h-4" />
            </div>
            <div className="overflow-hidden">
              <h1 className="text-sm font-bold text-white truncate">Painel do Evento</h1>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-pink-400 font-semibold uppercase tracking-wider">Seção:</span>
                <span className="text-xs font-semibold text-white truncate">{currentTab.label}</span>
              </div>
            </div>
          </div>

          <button 
            type="button"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)} 
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-slate-200 hover:text-white hover:bg-slate-700 text-xs font-medium transition-colors border border-slate-700"
            aria-label="Abrir ou fechar menu"
          >
            {isMobileMenuOpen ? (
              <>
                <X className="w-4 h-4 text-[#ef007e]" />
                <span className="text-[#ef007e] font-semibold">Fechar</span>
              </>
            ) : (
              <>
                <Menu className="w-4 h-4 text-white" />
                <span>Menu</span>
              </>
            )}
          </button>
        </div>

        {/* Retractable Dropdown Menu on Mobile */}
        {isMobileMenuOpen && (
          <div className="border-t border-slate-800 bg-slate-900/98 backdrop-blur-md px-3 py-3 space-y-1 shadow-2xl animate-in slide-in-from-top-2 duration-200">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 px-3 py-1">
              Navegar pelas seções
            </div>
            {navTabs.map(tab => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSelectTab(tab.id)}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive 
                      ? 'bg-[#ef007e] text-white font-semibold shadow-md shadow-pink-600/30' 
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                    <span>{tab.label}</span>
                  </div>
                  {isActive && <Check className="w-4 h-4 text-white" />}
                </button>
              );
            })}

            <div className="pt-2 mt-2 border-t border-slate-800 flex items-center justify-between px-2 text-xs">
              <a 
                href={`/e/${eventDetails.slug || resolvedHostId}`} 
                target="_blank" 
                rel="noopener noreferrer" 
                className="text-pink-400 hover:text-pink-300 py-1.5 flex items-center gap-1 font-medium"
              >
                Ver Site Público
                <ChevronRight className="w-3.5 h-3.5" />
              </a>
              <button onClick={logout} className="text-red-400 hover:text-red-300 py-1.5 font-medium">
                Sair
              </button>
            </div>
          </div>
        )}

        {/* Horizontal Fast Tab Pill Switcher on Mobile */}
        <div className="flex overflow-x-auto gap-1.5 px-3 py-2 bg-slate-950/80 border-t border-slate-800/80 no-scrollbar">
          {navTabs.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs shrink-0 whitespace-nowrap transition-all ${
                  isActive
                    ? 'bg-[#ef007e] text-white font-semibold shadow-xs shadow-pink-600/30'
                    : 'bg-slate-800 text-slate-300 hover:text-white hover:bg-slate-700'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Desktop Persistent Sidebar */}
      <aside className="hidden md:flex w-64 bg-slate-900 text-slate-300 flex-col shrink-0 min-h-screen border-r border-slate-800">
        <div className="p-6 border-b border-slate-800">
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#ef007e] animate-pulse"></span>
            <h1 className="text-lg font-bold text-white tracking-tight">Painel do Evento</h1>
          </div>
          <p className="text-xs text-pink-300/80 truncate font-medium">{eventDetails.title}</p>
        </div>
        
        <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto">
          {navTabs.map(tab => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectTab(tab.id)}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm transition-all ${
                  isActive 
                    ? 'bg-[#ef007e]/15 text-[#ef007e] font-semibold border-l-3 border-[#ef007e]' 
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon className={`w-4 h-4 ${isActive ? 'text-[#ef007e]' : 'text-slate-400'}`} />
                  <span>{tab.label}</span>
                </div>
                <div className="flex items-center gap-2">
                  {tab.id === 'finance' && pendingManualPixTxs.length > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500 text-white">
                      {pendingManualPixTxs.length}
                    </span>
                  )}
                  {isActive && <div className="w-1.5 h-1.5 rounded-full bg-[#ef007e]"></div>}
                </div>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 mt-auto bg-slate-950/40">
          <div className="mb-2 text-xs text-slate-500 px-3">
            Logado como: <span className="text-slate-300 font-medium">{host?.name}</span>
          </div>
          <a href={`/e/${eventDetails.slug || resolvedHostId}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 px-3 py-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors text-sm font-medium">
            <LayoutDashboard className="w-4 h-4 text-pink-400" />
            <span>Ver Site Público</span>
          </a>
          <button onClick={logout} className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors text-sm font-medium mt-1">
            <LogOut className="w-4 h-4" />
            <span>Sair</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area with Feedback Signals */}
      <main id="admin-content-view" ref={mainContentRef} className="flex-1 p-4 sm:p-6 md:p-10 overflow-y-auto">
        {/* Mobile Section Indicator Banner (Signals clearly which section was loaded) */}
        <div className="md:hidden flex items-center justify-between p-3.5 mb-6 bg-pink-50 border border-pink-200/80 rounded-2xl shadow-xs">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#ef007e] text-white rounded-xl shadow-xs">
              <CurrentIcon className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] uppercase font-bold tracking-wider text-pink-700 block">
                Seção Ativa
              </span>
              <span className="text-sm font-bold text-slate-900">{currentTab.label}</span>
            </div>
          </div>
          <span className="text-xs font-semibold text-[#ef007e] bg-white px-2.5 py-1 rounded-full border border-pink-200">
            Visualizando
          </span>
        </div>
        
        {/* OVERVIEW TAB */}
        {activeTab === 'overview' && (
          <div className="space-y-6 max-w-5xl mx-auto">
            <div>
              <h2 className="text-2xl font-bold text-slate-800">Visão Geral do Evento</h2>
              <p className="text-slate-500 text-sm">Resumo das principais métricas e status do seu evento.</p>
            </div>
            
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <div className="flex items-center gap-3 text-slate-500 mb-2">
                  <Users className="w-5 h-5 text-[#ef007e]" />
                  <span className="font-medium text-sm">Convidados Confirmados</span>
                </div>
                <div className="text-3xl font-bold text-slate-800">{guests.filter(g => g.status === 'Confirmado').length} <span className="text-sm font-normal text-slate-500">/ {guests.length}</span></div>
              </div>
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <div className="flex items-center gap-3 text-slate-500 mb-2">
                  <DollarSign className="w-5 h-5 text-[#ef007e]" />
                  <span className="font-medium text-sm">Arrecadação Total</span>
                </div>
                <div className="text-3xl font-bold text-slate-800">R$ {totalArrecadado.toFixed(2)}</div>
                <div className="mt-2 text-xs text-slate-500 flex flex-col gap-0.5">
                  <div className="flex justify-between"><span>Pix (Manual):</span> <span className="font-medium text-slate-700">R$ {totalPix.toFixed(2)}</span></div>
                  <div className="flex justify-between"><span>Cartão (Plataforma):</span> <span className="font-medium text-slate-700">R$ {totalCartao.toFixed(2)}</span></div>
                </div>
              </div>
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <div className="flex items-center gap-3 text-slate-500 mb-2">
                  <Receipt className="w-5 h-5 text-red-500" />
                  <span className="font-medium text-sm">Gastos Previstos</span>
                </div>
                <div className="text-3xl font-bold text-slate-800">R$ {totalExpenses.toFixed(2)}</div>
              </div>
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <div className="flex items-center gap-3 text-slate-500 mb-2">
                  <Gift className="w-5 h-5 text-[#ef007e]" />
                  <span className="font-medium text-sm">Presentes Recebidos</span>
                </div>
                <div className="text-3xl font-bold text-slate-800">{approvedTransactions.length}</div>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-6">
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <h3 className="font-semibold text-lg text-slate-800 mb-4">Próximos Pagamentos (Gastos)</h3>
                <div className="space-y-3">
                  {expenses.filter(e => e.status === 'Pendente').length === 0 ? (
                    <p className="text-sm text-slate-500">Nenhum gasto pendente.</p>
                  ) : expenses.filter(e => e.status === 'Pendente').map(e => (
                    <div key={e.id} className="flex justify-between items-center p-3 bg-slate-50 rounded-lg">
                      <div>
                        <p className="font-medium text-slate-800">{e.title}</p>
                        <p className="text-xs text-slate-500">{new Date(e.date).toLocaleDateString('pt-BR')}</p>
                      </div>
                      <span className="font-bold text-slate-700">R$ {e.amount.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <h3 className="font-semibold text-lg text-slate-800 mb-4">Status de Confirmações (RSVP)</h3>
                <div className="space-y-4">
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-slate-600">Confirmados</span>
                      <span className="font-medium">{guests.filter(g => g.status === 'Confirmado').length}</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2">
                      <div className="bg-pink-500 h-2 rounded-full" style={{ width: `${guests.length ? (guests.filter(g => g.status === 'Confirmado').length / guests.length) * 100 : 0}%` }}></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-slate-600">Pendentes</span>
                      <span className="font-medium">{guests.filter(g => g.status === 'Pendente').length}</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2">
                      <div className="bg-yellow-400 h-2 rounded-full" style={{ width: `${guests.length ? (guests.filter(g => g.status === 'Pendente').length / guests.length) * 100 : 0}%` }}></div>
                    </div>
                  </div>
                  <div>
                    <div className="flex justify-between text-sm mb-1">
                      <span className="text-slate-600">Não irão</span>
                      <span className="font-medium">{guests.filter(g => g.status === 'Não vai').length}</span>
                    </div>
                    <div className="w-full bg-slate-100 rounded-full h-2">
                      <div className="bg-red-400 h-2 rounded-full" style={{ width: `${guests.length ? (guests.filter(g => g.status === 'Não vai').length / guests.length) * 100 : 0}%` }}></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* GALLERY TAB */}
        {activeTab === 'gallery' && (
          <div className="space-y-6 max-w-5xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-slate-800">Galeria de Fotos</h2>
                <p className="text-slate-500 text-sm">
                  Gerencie as fotos exibidas na página pública do evento.{' '}
                  <button
                    type="button"
                    onClick={() => { setActiveTab('settings'); setSettingsStep(3); }}
                    className="text-[#ef007e] hover:underline font-medium cursor-pointer"
                  >
                    Editar texto acima da galeria
                  </button>
                </p>
              </div>

              {/* Supabase Egress Protection & Batch Optimize Action */}
              <button
                type="button"
                onClick={handleBatchOptimizeGallery}
                disabled={isOptimizingGallery || gallery.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white rounded-xl font-semibold text-sm transition-all shadow-xs border border-emerald-200 cursor-pointer disabled:opacity-50"
                title="Reduz o peso das fotos de até 15MB para ~250KB, economizando a cota de tráfego do Supabase"
              >
                <Sparkles className={`w-4 h-4 ${isOptimizingGallery ? 'animate-spin' : ''}`} />
                <span>
                  {isOptimizingGallery
                    ? `Otimizando fotos (${optimizationProgress?.current || 0}/${optimizationProgress?.total || gallery.length})...`
                    : 'Otimizar Peso das Fotos (Anti-Egress)'}
                </span>
              </button>
            </div>

            {/* Quota optimization info banner */}
            <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-4 flex items-start gap-3.5 shadow-2xs">
              <ShieldCheck className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
              <div className="text-xs text-emerald-950 space-y-1">
                <p className="font-semibold text-sm text-emerald-900">
                  Proteção Automática de Limite de Tráfego (Supabase)
                </p>
                <p className="text-emerald-800/90 leading-relaxed">
                  Fotos tiradas por celulares chegam a pesar 10MB a 15MB cada. Com mais de 30 fotos na página, cada visitante consumia mais de 150MB de dados!
                  Novos uploads já são otimizados automaticamente para ~250KB com cache de 1 ano. 
                  Clique em <strong>"Otimizar Peso das Fotos"</strong> para reprocessar fotos antigas e garantir que o consumo de tráfego fique bem abaixo do limite de 5.5 GB.
                </p>
              </div>
            </div>

            <form onSubmit={handleGallerySubmit} className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col md:flex-row gap-4 items-end">
              <div className="flex-1 w-full">
                <label className="block text-xs font-medium text-slate-500 mb-1">Upload de Fotos</label>
                <div className="flex items-center gap-2">
                  <input 
                    type="file" 
                    multiple 
                    accept="image/*"
                    onChange={handleMultiUpload}
                    className="block w-full text-sm text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-pink-50 file:text-[#d9006f] hover:file:bg-pink-100 cursor-pointer"
                  />
                </div>
              </div>
              <div className="flex-1 w-full">
                <label className="block text-xs font-medium text-slate-500 mb-1">URL (Alternativa)</label>
                <input type="url" value={galleryForm.url} onChange={e => setGalleryForm({...galleryForm, url: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm" placeholder="https://..." />
              </div>
              <div className="flex-1 w-full">
                <label className="block text-xs font-medium text-slate-500 mb-1">Legenda (Opcional)</label>
                <input type="text" value={galleryForm.caption} onChange={e => setGalleryForm({...galleryForm, caption: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm" placeholder="Ex: Nosso primeiro encontro" />
              </div>
              <div className="w-full md:w-32">
                <label className="block text-xs font-medium text-slate-500 mb-1">Ordem</label>
                <input type="number" value={galleryForm.order} onChange={e => setGalleryForm({...galleryForm, order: parseInt(e.target.value) || 0})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm" />
              </div>
              <button type="submit" className="w-full md:w-auto bg-slate-800 text-white px-6 py-2.5 rounded-lg text-sm font-medium hover:bg-slate-900 transition-colors">
                {isEditingGallery ? 'Salvar Edição' : 'Adicionar'}
              </button>
              {isEditingGallery && (
                <button type="button" onClick={() => { setIsEditingGallery(false); setGalleryForm({ id: '', url: '', storagePath: '', caption: '', order: 0 }) }} className="w-full md:w-auto bg-slate-200 text-slate-700 px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-slate-300 transition-colors">Cancelar</button>
              )}
            </form>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {gallery.sort((a,b) => a.order - b.order).map(img => (
                <div key={img.id} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden relative group">
                  <img src={img.url} alt={img.caption || 'Foto da galeria'} className="w-full h-40 object-cover" />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-between p-2">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => handleEditGallery(img)} className="p-1.5 bg-white text-slate-800 rounded-md hover:bg-pink-50 hover:text-[#ef007e]"><Edit className="w-4 h-4" /></button>
                      <button onClick={() => { toast('Confirmar exclusão?', { action: { label: 'Sim, Excluir', onClick: () => deleteGalleryImage(img.id) } }) }} className="p-1.5 bg-white text-slate-800 rounded-md hover:bg-red-50 hover:text-red-600"><Trash2 className="w-4 h-4" /></button>
                    </div>
                    {img.caption && <p className="text-white text-xs truncate drop-shadow-md">{img.caption}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SCHEDULE TAB */}
        {activeTab === 'schedule' && (
          <div className="space-y-6 max-w-5xl mx-auto">
            <div>
              <h2 className="text-2xl font-bold text-slate-800">Cronograma do Evento</h2>
              <p className="text-slate-500 text-sm">Defina os horários e atividades para os convidados.</p>
            </div>
            <form onSubmit={handleScheduleSubmit} className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col md:flex-row gap-4 items-end">
              <div className="w-full md:w-32">
                <label className="block text-xs font-medium text-slate-500 mb-1">Horário</label>
                <input required type="time" value={scheduleForm.time} onChange={e => setScheduleForm({...scheduleForm, time: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm" />
              </div>
              <div className="flex-1 w-full">
                <label className="block text-xs font-medium text-slate-500 mb-1">Título</label>
                <input required type="text" value={scheduleForm.title} onChange={e => setScheduleForm({...scheduleForm, title: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm" placeholder="Ex: Cerimônia" />
              </div>
              <div className="flex-1 w-full">
                <label className="block text-xs font-medium text-slate-500 mb-1">Descrição</label>
                <input type="text" value={scheduleForm.description} onChange={e => setScheduleForm({...scheduleForm, description: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm" placeholder="Opcional" />
              </div>
              <button type="submit" className="w-full md:w-auto bg-slate-800 text-white px-6 py-2.5 rounded-lg text-sm font-medium hover:bg-slate-900 transition-colors">
                {isEditingSchedule ? 'Salvar Edição' : 'Adicionar'}
              </button>
              {isEditingSchedule && (
                <button type="button" onClick={() => { setIsEditingSchedule(false); setScheduleForm({ id: '', time: '', title: '', description: '' }) }} className="w-full md:w-auto bg-slate-200 text-slate-700 px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-slate-300 transition-colors">Cancelar</button>
              )}
            </form>
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <tr>
                    <th className="px-6 py-4 font-semibold">Horário</th>
                    <th className="px-6 py-4 font-semibold">Atividade</th>
                    <th className="px-6 py-4 font-semibold text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {schedule.sort((a,b) => a.time.localeCompare(b.time)).map(item => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="px-6 py-4 font-medium text-slate-800">{item.time}</td>
                      <td className="px-6 py-4">
                        <div className="font-medium text-slate-800">{item.title}</div>
                        {item.description && <div className="text-slate-500 text-xs mt-0.5">{item.description}</div>}
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button onClick={() => handleEditSchedule(item)} className="p-1 text-slate-400 hover:text-[#ef007e] transition-colors mx-1"><Edit className="w-4 h-4" /></button>
                        <button onClick={() => { toast('Confirmar exclusão?', { action: { label: 'Sim, Excluir', onClick: () => deleteScheduleItem(item.id) } }) }} className="p-1 text-slate-400 hover:text-red-600 transition-colors mx-1"><Trash2 className="w-4 h-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* EXPENSES TAB */}
        {activeTab === 'expenses' && (
          <div className="space-y-6 max-w-5xl mx-auto">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-slate-800">Controle de Gastos</h2>
                <p className="text-slate-500 text-sm">Registre e acompanhe os pagamentos dos fornecedores.</p>
              </div>
              <div className="text-right">
                <div className="text-sm text-slate-500">Total</div>
                <div className="text-xl font-bold text-slate-800">R$ {totalExpenses.toFixed(2)}</div>
              </div>
            </div>
            <form onSubmit={handleExpenseSubmit} className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col md:flex-row gap-4 items-end">
              <div className="flex-1 w-full">
                <label className="block text-xs font-medium text-slate-500 mb-1">Fornecedor / Item</label>
                <input required type="text" value={expenseForm.title} onChange={e => setExpenseForm({...expenseForm, title: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm" placeholder="Ex: Fotógrafo" />
              </div>
              <div className="w-full md:w-32">
                <label className="block text-xs font-medium text-slate-500 mb-1">Valor (R$)</label>
                <input required type="number" step="0.01" min="0" value={expenseForm.amount} onChange={e => setExpenseForm({...expenseForm, amount: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm" placeholder="0.00" />
              </div>
              <div className="w-full md:w-40">
                <label className="block text-xs font-medium text-slate-500 mb-1">Vencimento</label>
                <input required type="date" value={expenseForm.date} onChange={e => setExpenseForm({...expenseForm, date: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm" />
              </div>
              <div className="w-full md:w-32">
                <label className="block text-xs font-medium text-slate-500 mb-1">Status</label>
                <select value={expenseForm.status} onChange={e => setExpenseForm({...expenseForm, status: e.target.value as ExpenseItem['status']})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm bg-white">
                  <option value="Pendente">Pendente</option>
                  <option value="Pago">Pago</option>
                </select>
              </div>
              <button type="submit" className="w-full md:w-auto bg-slate-800 text-white px-6 py-2.5 rounded-lg text-sm font-medium hover:bg-slate-900 transition-colors">
                {isEditingExpense ? 'Salvar Edição' : 'Adicionar'}
              </button>
              {isEditingExpense && (
                <button type="button" onClick={() => { setIsEditingExpense(false); setExpenseForm({ id: '', title: '', amount: '', date: '', status: 'Pendente' }) }} className="w-full md:w-auto bg-slate-200 text-slate-700 px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-slate-300 transition-colors">Cancelar</button>
              )}
            </form>
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <table className="w-full text-left text-sm text-slate-600">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <tr>
                    <th className="px-6 py-4 font-semibold">Fornecedor / Item</th>
                    <th className="px-6 py-4 font-semibold">Valor</th>
                    <th className="px-6 py-4 font-semibold">Vencimento</th>
                    <th className="px-6 py-4 font-semibold">Status</th>
                    <th className="px-6 py-4 font-semibold text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenses.sort((a,b) => new Date(a.date).getTime() - new Date(b.date).getTime()).map(exp => (
                    <tr key={exp.id} className="hover:bg-slate-50">
                      <td className="px-6 py-4 font-medium text-slate-800">{exp.title}</td>
                      <td className="px-6 py-4 font-bold text-slate-700">R$ {exp.amount.toFixed(2)}</td>
                      <td className="px-6 py-4 text-slate-500">{new Date(exp.date).toLocaleDateString('pt-BR')}</td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${exp.status === 'Pago' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'}`}>
                          {exp.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button onClick={() => handleEditExpense(exp)} className="p-1 text-slate-400 hover:text-[#ef007e] transition-colors mx-1"><Edit className="w-4 h-4" /></button>
                        <button onClick={() => deleteExpense(exp.id)} className="p-1 text-slate-400 hover:text-red-600 transition-colors mx-1"><Trash2 className="w-4 h-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* RSVP TAB */}
        {activeTab === 'rsvp' && (
          <div className="space-y-6 max-w-5xl mx-auto">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-slate-800">Gestão de Convidados</h2>
                <p className="text-slate-500 text-sm">Adicione convidados para que eles possam confirmar presença pelo site.</p>
              </div>
              <button onClick={handleExportCSV} className="flex items-center gap-2 bg-white border border-slate-300 text-slate-700 px-4 py-2 rounded-lg text-sm font-medium hover:bg-slate-50 transition-colors shadow-sm">
                <Download className="w-4 h-4" /> Exportar CSV
              </button>
            </div>

            <form onSubmit={handleGuestSubmit} className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 flex flex-col md:flex-row gap-4 items-end">
              <div className="flex-1 w-full">
                <label className="block text-xs font-medium text-slate-500 mb-1">Nome Completo</label>
                <input required type="text" value={guestForm.name} onChange={e => setGuestForm({...guestForm, name: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm" placeholder="Ex: Maria da Silva" />
              </div>
              <div className="w-full md:w-48">
                <label className="block text-xs font-medium text-slate-500 mb-1">Status (Manual)</label>
                <select value={guestForm.status} onChange={e => setGuestForm({...guestForm, status: e.target.value as Guest['status']})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm bg-white">
                  <option value="Pendente">Pendente</option>
                  <option value="Confirmado">Confirmado</option>
                  <option value="Não vai">Não vai</option>
                </select>
              </div>
              <button type="submit" className="w-full md:w-auto bg-slate-800 text-white px-6 py-2.5 rounded-lg text-sm font-medium hover:bg-slate-900 transition-colors">
                {isEditingGuest ? 'Salvar Edição' : 'Adicionar'}
              </button>
              {isEditingGuest && (
                <button type="button" onClick={() => { setIsEditingGuest(false); setGuestForm({ id: '', name: '', status: 'Pendente' }) }} className="w-full md:w-auto bg-slate-200 text-slate-700 px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-slate-300 transition-colors">Cancelar</button>
              )}
            </form>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm text-slate-600">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                    <tr>
                      <th className="px-6 py-4 font-semibold">Nome</th>
                      <th className="px-6 py-4 font-semibold">Status de Presença</th>
                      <th className="px-6 py-4 font-semibold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {guests.length === 0 ? (
                      <tr><td colSpan={3} className="px-6 py-8 text-center text-slate-500">Nenhum convidado cadastrado.</td></tr>
                    ) : guests.map(guest => (
                      <tr key={guest.id} className="hover:bg-slate-50">
                        <td className="px-6 py-4 font-medium text-slate-800">
    {guest.name}
    {guest.confirmationCode && (
      <div className="text-xs text-slate-400 mt-1">Código: {guest.confirmationCode}</div>
    )}
  </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${
                            guest.status === 'Confirmado' ? 'bg-green-100 text-green-800' : 
                            guest.status === 'Não vai' ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'
                          }`}>
                            {guest.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button onClick={() => {
    const slugOrId = eventDetails.slug || host?.id;
    const url = `${window.location.origin}/e/${slugOrId}?code=${guest.confirmationCode || ''}#rsvp`;
    navigator.clipboard.writeText(url);
    toast.success('Link copiado!');
  }} className="p-1 text-slate-400 hover:text-[#ef007e] transition-colors mx-1" title="Copiar Link RSVP"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg></button>
  <button onClick={() => handleEditGuest(guest)} className="p-1 text-slate-400 hover:text-[#ef007e] transition-colors mx-1"><Edit className="w-4 h-4" /></button>
                          <button onClick={() => { toast('Confirmar exclusão?', { action: { label: 'Sim, Excluir', onClick: () => deleteGuest(guest.id) } }) }} className="p-1 text-slate-400 hover:text-red-600 transition-colors mx-1"><Trash2 className="w-4 h-4" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* GIFTS CATALOG TAB */}
        {activeTab === 'gifts-catalog' && (
          <div className="space-y-6 max-w-5xl mx-auto">
            <div>
              <h2 className="text-2xl font-bold text-slate-800">Catálogo de Presentes</h2>
              <p className="text-slate-500 text-sm">
                Gerencie os presentes virtuais exibidos na página pública.{' '}
                <button
                  type="button"
                  onClick={() => { setActiveTab('settings'); setSettingsStep(3); }}
                  className="text-[#ef007e] hover:underline font-medium cursor-pointer"
                >
                  Editar texto acima dos presentes
                </button>
              </p>
            </div>

            <form onSubmit={handleGiftSubmit} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-4">
              <h3 className="text-sm font-semibold text-slate-700 uppercase tracking-wider">{isEditingGift ? 'Editar Presente' : 'Adicionar Novo Presente'}</h3>
                
              <div className="grid md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <FileUpload 
                    label="Imagem do Presente"
                    bucket="event_assets"
                    pathPrefix={`hosts/${resolvedHostId}/gifts`}
                    accept="image/*"
                    currentUrl={giftForm.imageUrl}
                    onUploadSuccess={(url, path) => setGiftForm({...giftForm, imageUrl: url, imageStoragePath: path})}
                    onClear={() => setGiftForm({...giftForm, imageUrl: '', imageStoragePath: ''})}
                  />
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-xs text-slate-400">Ou informe a URL manualmente:</span>
                    <input type="url" value={giftForm.imageUrl} onChange={e => setGiftForm({...giftForm, imageUrl: e.target.value})} className="flex-1 px-3 py-1.5 border border-slate-300 rounded focus:ring-1 focus:ring-[#ef007e] focus:outline-none text-xs" placeholder="https://..." />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Título</label>
                  <input required type="text" value={giftForm.title} onChange={e => setGiftForm({...giftForm, title: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm" placeholder="Ex: Cota da Lua de Mel" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    {giftForm.allowCustomAmount ? 'Valor Sugerido (Opcional)' : 'Valor do Presente (R$)'}
                  </label>
                  <input
                    required={!giftForm.allowCustomAmount}
                    type="number"
                    step="0.01"
                    min={giftForm.allowCustomAmount ? '0' : '0.01'}
                    value={giftForm.price}
                    onChange={e => setGiftForm({...giftForm, price: e.target.value})}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm"
                    placeholder={giftForm.allowCustomAmount ? 'Deixe vazio para valor livre' : '150.00'}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="flex items-start gap-3 p-3.5 bg-pink-50/60 border border-pink-200/80 rounded-xl cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={giftForm.allowCustomAmount}
                      onChange={e => setGiftForm({ ...giftForm, allowCustomAmount: e.target.checked })}
                      className="mt-0.5 w-4 h-4 accent-[#ef007e] rounded cursor-pointer"
                    />
                    <div className="text-xs">
                      <span className="font-semibold text-slate-800 block">
                        Valor personalizado (o convidado escolhe quanto quer dar)
                      </span>
                      <span className="text-slate-600 mt-0.5 block">
                        Ideal para Pix livre ou contribuições abertas. O convidado define o valor na hora de presentear e pode pagar via Pix Direto, Pix Mercado Pago ou Cartão de Crédito.
                      </span>
                    </div>
                  </label>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-slate-500 mb-1">Descrição</label>
                  <input required type="text" value={giftForm.description} onChange={e => setGiftForm({...giftForm, description: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm" placeholder="Mensagem para convencer o convidado..." />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">Categoria (Opcional)</label>
                  <input type="text" value={giftForm.category} onChange={e => setGiftForm({...giftForm, category: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm" placeholder="Ex: Viagem, Casa" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-500 mb-1">
                    Quantidade (Opcional{giftForm.allowCustomAmount ? ' — deixe vazio para ilimitado' : ''})
                  </label>
                  <input type="number" min="1" value={giftForm.quantity} onChange={e => setGiftForm({...giftForm, quantity: e.target.value})} className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none text-sm" placeholder={giftForm.allowCustomAmount ? 'Ilimitado' : 'Ex: 5'} />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                {isEditingGift && (
                  <button type="button" onClick={() => { setIsEditingGift(false); setGiftForm({ id: '', title: '', description: '', price: '', imageUrl: '', imageStoragePath: '', category: '', quantity: '', allowCustomAmount: false }) }} className="px-4 py-2 bg-slate-200 text-slate-700 rounded-lg text-sm font-medium hover:bg-slate-300">Cancelar</button>
                )}
                <button type="submit" className="px-6 py-2 bg-[#ef007e] text-white rounded-lg text-sm font-medium hover:bg-[#d9006f] shadow-sm">
                  {isEditingGift ? 'Salvar Alterações' : 'Criar Presente'}
                </button>
              </div>
            </form>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {gifts.length === 0 ? (
                <div className="col-span-full text-center py-8 text-slate-500">Nenhum presente cadastrado.</div>
              ) : gifts.map(g => (
                <div key={g.id} className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden flex flex-col">
                  <img src={g.imageUrl} alt={g.title} className="w-full h-32 object-cover" />
                  <div className="p-4 flex flex-col flex-1">
                    {g.category && <span className="text-xs text-[#ef007e] font-semibold uppercase mb-1">{g.category}</span>}
                    <h4 className="font-semibold text-slate-800">
                      {g.title} 
                      {g.quantity !== undefined ? <span className="text-xs font-normal text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full ml-2">Qtd: {g.quantity}</span> : null}
                      {(() => {
                        const activeResCount = (reservations || []).filter(r => r.giftId === g.id && r.status === 'reserved' && new Date(r.expiresAt) > new Date()).length;
                        return activeResCount > 0 ? (
                          <span className="text-[11px] font-semibold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full ml-1 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {activeResCount} travado (Pix 24h)
                          </span>
                        ) : null;
                      })()}
                    </h4>
                    <p className="text-sm text-slate-500 truncate mb-2">{g.description}</p>
                    <div className="mt-auto flex items-center justify-between pt-2 border-t border-slate-100">
                      <span className="font-bold text-slate-700">
                        {Boolean(g.allowCustomAmount) || Number(g.price) <= 0
                          ? (Number(g.price) > 0 ? `Valor livre (sug. R$ ${g.price.toFixed(2)})` : 'Valor livre')
                          : `R$ ${g.price.toFixed(2)}`}
                      </span>
                      <div className="flex gap-2">
                        <button onClick={() => handleEditGift(g)} className="p-1.5 text-slate-500 hover:text-[#ef007e] hover:bg-pink-50 rounded"><Edit className="w-4 h-4" /></button>
                        <button onClick={() => deleteGift(g.id)} className="p-1.5 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* FINANCE TAB */}
        {activeTab === 'finance' && (
          <div className="space-y-6 max-w-5xl mx-auto">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold text-slate-800">Financeiro & Arrecadação</h2>
                <p className="text-slate-500 text-sm">Resumo de presentes recebidos, Pix e cartões via Mercado Pago.</p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleExportFinancePDF}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#ef007e] text-white hover:bg-[#d9006f] rounded-xl font-semibold text-sm transition-all shadow-sm cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>Relatório PDF</span>
                </button>
                <label
                  className="inline-flex items-center gap-2 px-3 py-2.5 bg-white text-slate-600 rounded-xl text-xs font-medium border border-slate-200 cursor-pointer select-none"
                  title="Oculta registros de teste (ex.: valores de R$ 0,01 ou nomes contendo teste) apenas no CSV exportado"
                >
                  <input
                    type="checkbox"
                    checked={excludeTestsInCsv}
                    onChange={e => setExcludeTestsInCsv(e.target.checked)}
                    className="rounded border-slate-300 text-[#ef007e] focus:ring-[#ef007e]"
                  />
                  <span>Excluir testes no CSV</span>
                </label>
                <button
                  type="button"
                  onClick={handleExportFinanceCSV}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-white text-slate-700 hover:bg-slate-50 rounded-xl font-semibold text-sm transition-all shadow-xs border border-slate-300 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#ef007e]" />
                  <span>Exportar CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSyncMercadoPago(false)}
                  disabled={isSyncingMP}
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-pink-50 text-[#ef007e] hover:bg-[#ef007e] hover:text-white rounded-xl font-semibold text-sm transition-all shadow-xs border border-pink-200 cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncingMP ? 'animate-spin' : ''}`} />
                  <span>{isSyncingMP ? 'Sincronizando...' : 'Sincronizar com Mercado Pago'}</span>
                </button>
              </div>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <div className="flex items-center gap-3 text-slate-500 mb-2">
                  <DollarSign className="w-5 h-5 text-[#ef007e]" />
                  <span className="font-medium text-sm">Total Arrecadado</span>
                </div>
                <div className="text-3xl font-bold text-slate-800">R$ {totalArrecadado.toFixed(2)}</div>
              </div>
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <div className="flex items-center gap-3 text-slate-500 mb-2">
                  <QrCode className="w-5 h-5 text-[#ef007e]" />
                  <span className="font-medium text-sm">Via PIX</span>
                </div>
                <div className="text-3xl font-bold text-slate-800">R$ {totalPix.toFixed(2)}</div>
              </div>
              <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
                <div className="flex items-center gap-3 text-slate-500 mb-2">
                  <CreditCard className="w-5 h-5 text-[#ef007e]" />
                  <span className="font-medium text-sm">Via Cartão</span>
                </div>
                <div className="text-3xl font-bold text-slate-800">R$ {totalCartao.toFixed(2)}</div>
              </div>
            </div>

            {/* Pending Direct Pix Confirmations */}
            {pendingManualPixTxs.length > 0 && (
              <div className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-5 shadow-xs">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2 text-emerald-900 font-bold text-base">
                    <QrCode className="w-5 h-5 text-emerald-600" />
                    <span>Pix Direto Aguardando Confirmação de Recebimento</span>
                  </div>
                  <span className="text-xs bg-emerald-200 text-emerald-900 font-semibold px-2.5 py-0.5 rounded-full">
                    {pendingManualPixTxs.length} {pendingManualPixTxs.length === 1 ? 'pendente' : 'pendentes'}
                  </span>
                </div>
                <p className="text-xs text-emerald-800 mb-4 leading-relaxed">
                  Os convidados abaixo informaram que já realizaram a transferência via Pix Direto. Confira no extrato do seu banco e clique em <strong>Confirmar Pix Recebido</strong> para contabilizar na arrecadação e concluir o presente.
                </p>
                <div className="space-y-2">
                  {pendingManualPixTxs.map(tx => (
                    <div key={tx.id} className="bg-white p-3.5 rounded-xl border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm shadow-2xs">
                      <div>
                        <p className="font-semibold text-slate-800">{tx.donorName}</p>
                        <p className="text-xs text-slate-500">
                          Presente: <strong>{tx.giftTitle}</strong> • R$ {tx.amount.toFixed(2)}
                        </p>
                        <p className="text-[11px] text-emerald-700 mt-0.5">
                          Informado em: {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(tx.date))}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={approvingTxId === tx.id}
                        onClick={async () => {
                          setApprovingTxId(tx.id);
                          try {
                            const ok = await approveManualTransaction(tx.id, tx.external_reference, tx);
                            if (ok) {
                              toast.success('Pix Direto confirmado e contabilizado com sucesso!');
                            } else {
                              toast.error('Não foi possível confirmar o Pix.');
                            }
                          } finally {
                            setApprovingTxId(null);
                          }
                        }}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-lg text-xs font-semibold transition-colors shrink-0 cursor-pointer"
                      >
                        {approvingTxId === tx.id ? 'Confirmando...' : 'Confirmar Pix Recebido'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Active 24h PIX Locks Section */}
            {(() => {
              const activeResList = (reservations || []).filter(r => r.status === 'reserved' && new Date(r.expiresAt) > new Date());
              if (activeResList.length === 0) return null;

              return (
                <div className="bg-amber-50/70 border border-amber-200/80 rounded-2xl p-5 shadow-xs">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2 text-amber-900 font-bold text-base">
                      <Clock className="w-5 h-5 text-amber-600" />
                      <span>Presentes com Trava de Pix (Validade de 24 horas)</span>
                    </div>
                    <span className="text-xs bg-amber-200/80 text-amber-900 font-semibold px-2.5 py-0.5 rounded-full">
                      {activeResList.length} {activeResList.length === 1 ? 'item travado' : 'itens travados'}
                    </span>
                  </div>
                  <p className="text-xs text-amber-800 mb-4 leading-relaxed">
                    Estes presentes estão temporariamente travados para evitar compras duplicadas enquanto o pagador conclui o Pix. Se o pagamento não for feito dentro do prazo de 24h, a trava cai automaticamente e o presente volta à quantidade normal. Você também pode confirmar o recebimento ou liberar a trava manualmente:
                  </p>
                  <div className="space-y-2">
                    {activeResList.map(res => {
                      const matchingPendingTx = pendingManualPixTxs.find(
                        t =>
                          (t.external_reference && t.external_reference === res.id) ||
                          (t.gift_id && t.gift_id === res.giftId && t.donorName?.trim().toLowerCase() === res.donorName?.trim().toLowerCase())
                      );
                      return (
                        <div key={res.id} className="bg-white p-3.5 rounded-xl border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm shadow-2xs">
                          <div>
                            <p className="font-semibold text-slate-800">{res.donorName}</p>
                            <p className="text-xs text-slate-500">Presente: <strong>{res.giftTitle}</strong> • R$ {res.amount.toFixed(2)}</p>
                            <p className="text-[11px] text-amber-600 mt-0.5">
                              Gerado em: {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(res.createdAt))} • Expira em 24h
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {matchingPendingTx && (
                              <button
                                type="button"
                                disabled={approvingTxId === matchingPendingTx.id}
                                onClick={async () => {
                                  setApprovingTxId(matchingPendingTx.id);
                                  try {
                                    const ok = await approveManualTransaction(
                                      matchingPendingTx.id,
                                      matchingPendingTx.external_reference || res.id,
                                      matchingPendingTx
                                    );
                                    if (ok) {
                                      toast.success('Pix Direto confirmado e contabilizado com sucesso!');
                                    } else {
                                      toast.error('Não foi possível confirmar o Pix.');
                                    }
                                  } finally {
                                    setApprovingTxId(null);
                                  }
                                }}
                                className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                              >
                                {approvingTxId === matchingPendingTx.id ? 'Confirmando...' : 'Confirmar Pix Recebido'}
                              </button>
                            )}
                            <button
                              onClick={async () => {
                                if (window.confirm(`Deseja liberar a trava do presente "${res.giftTitle}" para que volte a ficar disponível no estoque imediatamente?`)) {
                                  const success = await releaseReservation(res.id);
                                  if (success) {
                                    toast.success("Trava liberada com sucesso! O presente voltou à quantidade normal.");
                                  } else {
                                    toast.error("Não foi possível liberar a trava.");
                                  }
                                }
                              }}
                              className="px-3.5 py-1.5 bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                            >
                              Liberar Trava / Voltar ao Estoque
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}

            <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200">
              <div className="flex items-center justify-between mb-6">
                <h3 className="font-semibold text-lg text-slate-800">Transações Recentes</h3>
              </div>
              
              <div className="space-y-4">
                {transactions.length === 0 ? (
                  <p className="text-center text-slate-500 py-4">Nenhuma transação recebida ainda.</p>
                ) : transactions.map(tx => (
                  <div key={tx.id} className="flex flex-col sm:flex-row sm:items-center justify-between p-4 bg-slate-50 rounded-lg border border-slate-100 gap-4">
                    <div>
                      <p className="font-medium text-slate-800">{tx.donorName}</p>
                      <p className="text-sm text-slate-500">Presente: {tx.giftTitle}</p>
                      <p className="text-xs text-slate-400 mt-1">
                        {new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(tx.date))}
                      </p>
                      {tx.grossAmount && tx.feeAmount && tx.feeAmount > 0 ? (
                        <p className="text-[11px] text-slate-500 mt-1">
                          Pago pelo convidado: <strong>R$ {tx.grossAmount.toFixed(2)}</strong> • Taxa MP: -R$ {tx.feeAmount.toFixed(2)}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-3 text-right">
                      {(tx.method === 'Pix Direto' || tx.method?.toLowerCase().includes('pix direto')) && (tx.status === 'pending' || tx.status === 'Pendente') && (
                        <button
                          type="button"
                          disabled={approvingTxId === tx.id}
                          onClick={async () => {
                            setApprovingTxId(tx.id);
                            try {
                              const ok = await approveManualTransaction(tx.id, tx.external_reference, tx);
                              if (ok) {
                                toast.success('Pix Direto confirmado com sucesso!');
                              } else {
                                toast.error('Não foi possível confirmar o Pix.');
                              }
                            } finally {
                              setApprovingTxId(null);
                            }
                          }}
                          className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-lg text-xs font-semibold transition-colors cursor-pointer"
                        >
                          {approvingTxId === tx.id ? 'Confirmando...' : 'Confirmar Pix Recebido'}
                        </button>
                      )}
                      <div className="flex flex-col items-end">
                        <span className="font-bold text-[#d9006f]">R$ {tx.amount.toFixed(2)}</span>
                        {tx.grossAmount && tx.feeAmount && tx.feeAmount > 0 ? (
                          <span className="text-[10px] font-semibold text-emerald-700">Líquido na conta</span>
                        ) : null}
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-xs font-medium bg-slate-200 text-slate-600 px-2 py-0.5 rounded">{tx.method}</span>
                          <span className={`text-xs font-medium px-2 py-0.5 rounded ${
                            tx.status === 'approved' || tx.status === 'Concluído' ? 'bg-pink-100 text-[#d9006f]' :
                            tx.status === 'pending' || tx.status === 'in_process' || tx.status === 'Pendente' ? 'bg-amber-100 text-amber-700' :
                            tx.status === 'checkout_started' ? 'bg-blue-100 text-blue-700' :
                            'bg-red-100 text-red-700'
                          }`}>
                            {
                              tx.status === 'checkout_started' ? 'Checkout Iniciado' :
                              tx.status === 'pending' ? 'Aguardando Pagamento' :
                              tx.status === 'in_process' ? 'Em Análise' :
                              tx.status === 'approved' ? 'Aprovado' :
                              tx.status === 'rejected' ? 'Recusado' :
                              tx.status === 'cancelled' ? 'Cancelado' :
                              tx.status === 'refunded' ? 'Estornado' :
                              tx.status === 'expired' ? 'Expirado' : tx.status
                            }
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* PAYMENTS CONFIG TAB */}
        {activeTab === 'payments-config' && (
          <div className="space-y-6 max-w-3xl mx-auto">
            <div>
              <h2 className="text-2xl font-bold text-slate-800">Meios de Pagamento</h2>
              <p className="text-slate-500 text-sm">Configure como você receberá os presentes via Pix e Cartão.</p>
            </div>

            {pendingManualPixTxs.length > 0 && (
              <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm">
                    <QrCode className="w-4 h-4 text-emerald-600" />
                    <span>
                      {pendingManualPixTxs.length} {pendingManualPixTxs.length === 1 ? 'Pix Direto aguardando sua confirmação' : 'Pix Diretos aguardando sua confirmação'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('finance')}
                    className="text-xs font-semibold text-emerald-700 hover:text-emerald-900 underline cursor-pointer text-left sm:text-right"
                  >
                    Ver tudo em Arrecadação →
                  </button>
                </div>
                <div className="space-y-2">
                  {pendingManualPixTxs.map(tx => (
                    <div key={tx.id} className="bg-white p-3 rounded-lg border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-semibold text-slate-800">{tx.donorName} — R$ {tx.amount.toFixed(2)}</p>
                        <p className="text-slate-500">Presente: {tx.giftTitle}</p>
                      </div>
                      <button
                        type="button"
                        disabled={approvingTxId === tx.id}
                        onClick={async () => {
                          setApprovingTxId(tx.id);
                          try {
                            const ok = await approveManualTransaction(tx.id, tx.external_reference, tx);
                            if (ok) {
                              toast.success('Pix Direto confirmado e contabilizado com sucesso!');
                            } else {
                              toast.error('Não foi possível confirmar o Pix.');
                            }
                          } finally {
                            setApprovingTxId(null);
                          }
                        }}
                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white rounded-lg font-semibold transition-colors shrink-0 cursor-pointer"
                      >
                        {approvingTxId === tx.id ? 'Confirmando...' : 'Confirmar Pix Recebido'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <form onSubmit={handlePaymentSave} className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 space-y-6">
              
              <div className="border-b border-slate-100 pb-6 mb-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-700 flex items-center gap-2">
                      <QrCode className="w-5 h-5 text-[#ef007e]" /> Pix Direto (Taxa Zero)
                    </h3>
                    <p className="text-sm text-slate-500 mt-0.5">
                      Receba 100% do valor diretamente na sua conta bancária via QR Code Pix sem passar pelo checkout do Mercado Pago.
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2.5 cursor-pointer bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200 shrink-0">
                    <input
                      type="checkbox"
                      checked={paymentForm.enableManualPix}
                      onChange={e => setPaymentForm({ ...paymentForm, enableManualPix: e.target.checked })}
                      className="w-4 h-4 accent-[#ef007e] rounded cursor-pointer"
                    />
                    <span className="text-xs font-semibold text-slate-700">Exibir na lista de presentes</span>
                  </label>
                </div>
                
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Tipo de Chave</label>
                    <select 
                      value={paymentForm.pixKeyType}
                      onChange={e => setPaymentForm({...paymentForm, pixKeyType: e.target.value as any})}
                      className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none bg-white" 
                    >
                      <option value="cpf">CPF</option>
                      <option value="cnpj">CNPJ</option>
                      <option value="email">E-mail</option>
                      <option value="phone">Celular</option>
                      <option value="random">Chave Aleatória</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Chave Pix</label>
                    <input 
                      type="text" 
                      required
                      value={paymentForm.pixKey}
                      onChange={e => setPaymentForm({...paymentForm, pixKey: e.target.value})}
                      className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none" 
                      placeholder="Sua chave pix"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Nome Completo do Recebedor</label>
                    <input 
                      type="text" 
                      required
                      value={paymentForm.receiverName}
                      onChange={e => setPaymentForm({...paymentForm, receiverName: e.target.value})}
                      className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none" 
                      placeholder="Como aparece no banco"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Cidade (Opcional)</label>
                    <input 
                      type="text" 
                      value={paymentForm.city}
                      onChange={e => setPaymentForm({...paymentForm, city: e.target.value})}
                      className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none" 
                      placeholder="Ex: São Paulo"
                    />
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-lg font-semibold text-slate-700 flex items-center gap-2 mb-4">
                  <CreditCard className="w-5 h-5 text-[#ef007e]" /> Integração de Cartão de Crédito & Pix Automático
                </h3>
                
                <div className="grid md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Gateway de Pagamento</label>
                    <select 
                      value={paymentForm.gatewayProvider}
                      onChange={e => setPaymentForm({...paymentForm, gatewayProvider: e.target.value as any})}
                      className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none bg-white" 
                    >
                      <option value="simulated">Simulado (Apenas testes)</option>
                      <option value="mercadopago">Mercado Pago</option>
                    </select>
                  </div>
                </div>
                
                {paymentForm.gatewayProvider === 'mercadopago' && (
                  <div className="space-y-4 mt-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        Access Token de Produção (Mercado Pago)
                      </label>
                      <input 
                        type="password" 
                        value={paymentForm.gatewayAccessToken}
                        onChange={e => setPaymentForm({...paymentForm, gatewayAccessToken: e.target.value})}
                        className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none font-mono text-xs" 
                        placeholder="APP_USR-..."
                      />
                      <p className="text-xs text-slate-500 mt-1">
                        Se você já configurou a variável de ambiente <code>MERCADO_PAGO_ACCESS_TOKEN</code> no painel, este campo é opcional.
                      </p>
                    </div>

                    {/* Fee Pass-Through Card */}
                    <div className="p-5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <ShieldCheck className="w-5 h-5 text-emerald-600 mt-0.5 shrink-0" />
                          <div>
                            <p className="text-sm font-bold text-emerald-950">
                              Repassar Taxas ao Convidado (Receber 100% do Valor Definido)
                            </p>
                            <p className="text-xs text-emerald-800 mt-0.5 leading-relaxed">
                              O Mercado Pago desconta uma tarifa em toda venda (Pix ~0,99% e Cartão ~4,98%). Com esta opção ativada, o sistema acrescenta a tarifa no checkout para que o valor líquido depositado na sua conta seja exatamente o preço do presente!
                            </p>
                          </div>
                        </div>
                        <label className="inline-flex items-center gap-2 cursor-pointer bg-white px-3.5 py-2 rounded-xl border border-emerald-300 shrink-0 shadow-2xs">
                          <input
                            type="checkbox"
                            checked={paymentForm.passFeesToBuyer}
                            onChange={e => setPaymentForm({ ...paymentForm, passFeesToBuyer: e.target.checked })}
                            className="w-4 h-4 accent-emerald-600 rounded cursor-pointer"
                          />
                          <span className="text-xs font-bold text-emerald-900">
                            {paymentForm.passFeesToBuyer ? 'Ativado' : 'Desativado'}
                          </span>
                        </label>
                      </div>

                      {paymentForm.passFeesToBuyer && (
                        <>
                          <div className="grid sm:grid-cols-2 gap-4 pt-2 border-t border-emerald-200/70">
                            <div>
                              <label className="block text-xs font-semibold text-emerald-900 mb-1">
                                Tarifa Pix Mercado Pago (%)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                max="25"
                                value={paymentForm.pixFeePercent}
                                onChange={e => setPaymentForm({ ...paymentForm, pixFeePercent: parseFloat(e.target.value) || 0 })}
                                className="w-full px-3 py-2 border border-emerald-300 rounded-lg bg-white text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                              />
                              <p className="text-[11px] text-emerald-700 mt-1">Padrão Mercado Pago Brasil: 0,99%</p>
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-emerald-900 mb-1">
                                Tarifa Cartão na Hora (%)
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0"
                                max="25"
                                value={paymentForm.cardFeePercent}
                                onChange={e => setPaymentForm({ ...paymentForm, cardFeePercent: parseFloat(e.target.value) || 0 })}
                                className="w-full px-3 py-2 border border-emerald-300 rounded-lg bg-white text-sm font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                              />
                              <p className="text-[11px] text-emerald-700 mt-1">Padrão na hora: 4,98% (ajuste se usar 14/30 dias)</p>
                            </div>
                          </div>

                          {/* Live Simulation Preview */}
                          {(() => {
                            const simPix = calculateGrossAmount(100, paymentForm.pixFeePercent);
                            const simCard = calculateGrossAmount(100, paymentForm.cardFeePercent);
                            return (
                              <div className="bg-white/90 rounded-lg p-3 border border-emerald-200 text-xs text-slate-700 space-y-1">
                                <p className="font-semibold text-emerald-950">Simulação para um presente de R$ 100,00:</p>
                                <p>
                                  • No <strong>Pix MP</strong>: convidado paga <strong>R$ {simPix.grossAmount.toFixed(2)}</strong> → MP desconta {simPix.feePercent}% → você recebe <strong>R$ 100,00 líquidos</strong>.
                                </p>
                                <p>
                                  • No <strong>Cartão à vista</strong>: convidado paga <strong>R$ {simCard.grossAmount.toFixed(2)}</strong> → MP desconta {simCard.feePercent}% → você recebe <strong>R$ 100,00 líquidos</strong>.
                                </p>
                                <p className="text-[11px] text-slate-500 pt-1">
                                  Importante: No painel da sua conta Mercado Pago, mantenha a opção <em>"Parcelamento sem juros"</em> desativada para que os juros de parcelamento (2x a 12x) continuem sendo pagos pelo convidado.
                                </p>
                              </div>
                            );
                          })()}
                        </>
                      )}
                    </div>
                    
                    <div className="p-4 bg-amber-50 border border-amber-200 rounded-lg flex gap-3">
                      <div className="flex-shrink-0">
                        <QrCode className="w-5 h-5 text-amber-600 mt-0.5" />
                      </div>
                      <div className="text-xs text-amber-900 space-y-1.5">
                        <p className="font-semibold text-sm text-amber-950">Orientações para o Pix em Produção funcionar perfeitamente:</p>
                        <p>1. <strong>Chave Pix cadastrada:</strong> A sua conta Mercado Pago recebedora deve ter pelo menos uma chave Pix cadastrada no aplicativo do Mercado Pago.</p>
                        <p>2. <strong>Autopagamento Proibido:</strong> O Mercado Pago impede que você pague a si mesmo. Para testar, use uma aba anônima ou conta de outra pessoa.</p>
                      </div>
                    </div>
                  </div>
                )}
                
                {paymentForm.gatewayProvider === 'simulated' && (
                  <p className="text-xs text-slate-500 mt-2">
                    No modo <strong>Simulado</strong>, os pagamentos aparecerão no extrato como "Concluído" instantaneamente sem cobrar um cartão real.
                  </p>
                )}
              </div>

              <button type="submit" className="w-full bg-slate-900 text-white py-3 rounded-lg font-medium hover:bg-slate-800 transition-colors cursor-pointer">
                Salvar Configurações de Pagamento
              </button>
            </form>
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === 'settings' && (
          <div className="space-y-6 max-w-3xl mx-auto">
            <div>
              <h2 className="text-2xl font-bold text-slate-800">Configurações</h2>
              <p className="text-slate-500 text-sm">Altere as informações públicas do seu evento.</p>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              {/* Stepper */}
              <div className="bg-slate-50 border-b border-slate-200 p-4">
                <div className="flex items-center justify-between max-w-md mx-auto relative">
                  <div className="absolute left-0 top-1/2 w-full h-0.5 bg-slate-200 -z-10 -translate-y-1/2" />
                  <div className="absolute left-0 top-1/2 h-0.5 bg-[#ef007e] -z-10 -translate-y-1/2 transition-all duration-300" style={{ width: settingsStep === 1 ? '0%' : settingsStep === 2 ? '50%' : '100%' }} />
                  {[1, 2, 3].map((step) => (
                    <button 
                      key={step} 
                      type="button"
                      onClick={() => setSettingsStep(step)}
                      className={`flex flex-col items-center gap-1 bg-slate-50 px-2 cursor-pointer focus:outline-none ${settingsStep >= step ? 'text-[#ef007e]' : 'text-slate-400'}`}
                    >
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center font-medium border-2 transition-colors ${settingsStep >= step ? 'bg-[#ef007e] border-[#ef007e] text-white' : 'bg-white border-slate-300 hover:border-[#ef007e] hover:text-[#ef007e]'}`}>
                        {step}
                      </div>
                      <span className={`text-xs font-medium hidden sm:block transition-colors ${settingsStep >= step ? 'text-[#ef007e]' : 'hover:text-[#ef007e]'}`}>
                        {step === 1 ? 'Evento' : step === 2 ? 'Local' : 'Aparência'}
                      </span>
                    </button>
                  ))}
                </div>
                <div className="text-center mt-2 sm:hidden text-sm font-medium text-slate-700">
                  Etapa {settingsStep} de 3 — {settingsStep === 1 ? 'Informações do evento' : settingsStep === 2 ? 'Local do evento' : 'Aparência e Conteúdo'}
                </div>
              </div>

              <form onSubmit={handleSettingsSave} className="p-6">
                {settingsStep === 1 && (
                  <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Tipo de Evento</label>
                        <select 
                          value={settingsForm.eventType}
                          onChange={e => setSettingsForm({...settingsForm, eventType: e.target.value as 'casamento' | 'aniversário'})}
                          className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none bg-white" 
                        >
                          <option value="casamento">Casamento</option>
                          <option value="aniversário">Aniversário</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Título do Evento</label>
                        <input 
                          type="text" 
                          required
                          value={settingsForm.title}
                          onChange={e => {
                            const newTitle = e.target.value;
                            if (!isSlugManual) {
                              setSettingsForm({...settingsForm, title: newTitle, slug: newTitle.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/[^a-z0-9 -]/g, '').replace(/\s+/g, '-')});
                            } else {
                              setSettingsForm({...settingsForm, title: newTitle});
                            }
                          }}
                          className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none"
                          placeholder={`Ex: ${settingsForm.eventType === 'casamento' ? 'Casamento de João e Maria' : 'Aniversário de Giullia'}`}
                        />
                      </div>

                      <div className="bg-slate-50 p-4 rounded-lg border border-slate-200">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="overflow-hidden">
                            <span className="block text-sm text-slate-500 mb-1">URL da página</span>
                            <span className="text-sm font-medium text-slate-900 truncate block">
                              /e/{settingsForm.slug || 'seu-evento'}
                            </span>
                          </div>
                          <button 
                            type="button"
                            onClick={() => setShowManualSlug(!showManualSlug)} 
                            className="text-sm text-[#ef007e] font-medium hover:text-[#d9006f] whitespace-nowrap self-start sm:self-auto"
                          >
                            {showManualSlug ? 'Ocultar' : 'Editar URL'}
                          </button>
                        </div>
                        
                        {showManualSlug && (
                          <div className="mt-4 pt-4 border-t border-slate-200">
                            <label className="block text-sm font-medium text-slate-700 mb-1">Personalizar URL (Slug)</label>
                            <div className="flex">
                              <span className="inline-flex items-center px-3 rounded-l-lg border border-r-0 border-slate-300 bg-slate-100 text-slate-500 sm:text-sm">
                                /e/
                              </span>
                              <input 
                                type="text" 
                                value={settingsForm.slug} 
                                onChange={e => {
                                  setIsSlugManual(true);
                                  setSettingsForm({...settingsForm, slug: e.target.value.replace(/[^a-z0-9-]/gi, '-').toLowerCase()})
                                }} 
                                className="flex-1 px-4 py-2 border border-slate-300 rounded-none rounded-r-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none" 
                                placeholder="meu-evento" 
                              />
                            </div>
                            <p className="text-xs text-slate-500 mt-1">Apenas letras, números e hifens.</p>
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">Data e Hora do Evento</label>
                        <input 
                          type="datetime-local" 
                          required
                          value={formatDateTimeForInput(settingsForm.date)}
                          onChange={e => {
                            const val = e.target.value;
                            setSettingsForm({
                              ...settingsForm,
                              date: val ? toLocalIsoWithOffset(val) : ''
                            });
                          }}
                          className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none" 
                        />
                      </div>
                    </div>
                  </div>
                )}

                {settingsStep === 2 && (
                  <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Onde será o evento?</label>
                      <input 
                        type="text" 
                        value={settingsForm.locationName}
                        onChange={e => {
                          setSettingsForm({...settingsForm, locationName: e.target.value, locationMapsLink: ''});
                        }}
                        className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none" 
                        placeholder="Digite o nome do local ou endereço"
                      />
                      <p className="text-xs text-slate-500 mt-2">Ex.: Salão Jardim, Igreja Central ou Rua Almerim, 115</p>
                    </div>

                    {!showAdvancedAddress && (
                      <button 
                        type="button" 
                        onClick={() => setShowAdvancedAddress(true)}
                        className="text-sm font-medium text-[#ef007e] flex items-center gap-1 hover:text-[#d9006f]"
                      >
                        <Plus className="w-4 h-4" /> Adicionar detalhes do endereço
                      </button>
                    )}

                    {showAdvancedAddress && (
                      <div className="bg-slate-50 p-4 rounded-lg border border-slate-200 space-y-4">
                        <div>
                          <label className="block text-sm font-medium text-slate-700 mb-1">Endereço / Rua (e Número)</label>
                          <input 
                            type="text" 
                            value={settingsForm.locationAddress}
                            onChange={e => setSettingsForm({...settingsForm, locationAddress: e.target.value})}
                            className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none" 
                          />
                        </div>
                        <div className="grid sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Cidade</label>
                            <input 
                              type="text" 
                              value={settingsForm.locationCity}
                              onChange={e => setSettingsForm({...settingsForm, locationCity: e.target.value})}
                              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none" 
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-slate-700 mb-1">Estado (UF)</label>
                            <input 
                              type="text" 
                              maxLength={2}
                              value={settingsForm.locationState}
                              onChange={e => setSettingsForm({...settingsForm, locationState: e.target.value.toUpperCase()})}
                              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none" 
                            />
                          </div>
                        </div>
                        <button 
                          type="button" 
                          onClick={() => setShowAdvancedAddress(false)}
                          className="text-sm font-medium text-slate-500 hover:text-slate-700"
                        >
                          Ocultar detalhes
                        </button>
                      </div>
                    )}

                    {/* Google Maps Actions */}
                    <div className="pt-4 border-t border-slate-100 flex flex-col gap-3">
                      {(settingsForm.locationName || settingsForm.locationAddress) && (
                        <a 
                          href={settingsForm.locationMapsLink || `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([settingsForm.locationName, settingsForm.locationAddress, settingsForm.locationCity, settingsForm.locationState].filter(Boolean).join(', '))}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-lg font-medium transition-colors sm:self-start w-full sm:w-auto"
                        >
                          <svg className="w-5 h-5 text-blue-500" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z"/>
                          </svg>
                          Ver no Google Maps
                        </a>
                      )}

                      <div>
                        <button 
                          type="button"
                          onClick={() => setShowAdvancedMaps(!showAdvancedMaps)}
                          className="text-sm text-slate-500 hover:text-slate-700 font-medium"
                        >
                          Opções avançadas
                        </button>
                        
                        {showAdvancedMaps && (
                          <div className="mt-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                            <label className="block text-sm font-medium text-slate-700 mb-1">Usar um link personalizado do Google Maps</label>
                            <input 
                              type="text" 
                              value={settingsForm.locationMapsLink}
                              onChange={e => setSettingsForm({...settingsForm, locationMapsLink: e.target.value})}
                              placeholder="https://maps.app.goo.gl/..."
                              className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none" 
                            />
                            <p className="text-xs text-slate-500 mt-1">Se preenchido, ignoramos a pesquisa automática e usamos este link.</p>
                          </div>
                        )}
                      </div>
                    </div>

                  </div>
                )}

                {settingsStep === 3 && (
                  <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">Tipo de Capa</label>
                      <select 
                        value={settingsForm.coverMediaType} 
                        onChange={e => setSettingsForm({...settingsForm, coverMediaType: e.target.value as any})} 
                        className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none bg-white"
                      >
                        <option value="image">Imagem</option>
                        <option value="video">Vídeo</option>
                      </select>
                    </div>

                    {settingsForm.coverMediaType === 'video' ? (
                      <div>
                        <FileUpload 
                          label="Vídeo de Capa (MP4, WebM)"
                          bucket="event_assets"
                          pathPrefix={`hosts/${resolvedHostId}/videos`}
                          accept="video/mp4,video/webm"
                          currentUrl={settingsForm.coverVideoUrl}
                          onUploadSuccess={(url, path) => setSettingsForm({...settingsForm, coverVideoUrl: url, coverVideoStoragePath: path})}
                          onClear={() => setSettingsForm({...settingsForm, coverVideoUrl: '', coverVideoStoragePath: ''})}
                        />
                      </div>
                    ) : (
                      <div>
                        <FileUpload 
                          label="Foto de Capa (Hero)"
                          bucket="event_assets"
                          pathPrefix={`hosts/${resolvedHostId}/cover`}
                          accept="image/*"
                          currentUrl={settingsForm.coverImage}
                          onUploadSuccess={(url, path) => setSettingsForm({...settingsForm, coverImage: url, coverStoragePath: path})}
                          onClear={() => setSettingsForm({...settingsForm, coverImage: '', coverStoragePath: ''})}
                        />
                      </div>
                    )}
                    
                    <div>
                      <label className="block text-sm font-medium text-slate-700 mb-1">
                        História ({settingsForm.eventType === 'casamento' ? 'do Casal' : 'do Aniversariante'})
                      </label>
                      <textarea 
                        rows={6}
                        value={settingsForm.story}
                        onChange={e => setSettingsForm({...settingsForm, story: e.target.value})}
                        onBlur={e => setSettingsForm({...settingsForm, story: cleanStoryText(e.target.value)})}
                        className="w-full px-4 py-3 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none resize-y" 
                        placeholder="Conte um pouco da sua história..."
                      />
                      <p className="text-[11px] text-slate-400 mt-1">
                        Acentos e cedilhas são ajustados e formatados automaticamente para exibição perfeita.
                      </p>
                    </div>

                    <div className="grid sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                          Texto acima da Galeria de Fotos
                        </label>
                        <textarea
                          rows={3}
                          value={settingsForm.gallerySubtitle}
                          onChange={e => setSettingsForm({ ...settingsForm, gallerySubtitle: e.target.value })}
                          onBlur={e => setSettingsForm({ ...settingsForm, gallerySubtitle: cleanStoryText(e.target.value) })}
                          className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none resize-y text-sm"
                          placeholder="Momentos especiais registrados para celebrar com quem amamos."
                        />
                        <p className="text-[11px] text-slate-400 mt-1">
                          Se deixar em branco, o texto padrão será exibido.
                        </p>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-1">
                          Texto acima da Lista de Presentes
                        </label>
                        <textarea
                          rows={3}
                          value={settingsForm.giftsSubtitle}
                          onChange={e => setSettingsForm({ ...settingsForm, giftsSubtitle: e.target.value })}
                          onBlur={e => setSettingsForm({ ...settingsForm, giftsSubtitle: cleanStoryText(e.target.value) })}
                          className="w-full px-4 py-2.5 border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#ef007e] focus:outline-none resize-y text-sm"
                          placeholder={`A sua presença é o ${settingsForm.eventType === 'casamento' ? 'nosso' : 'meu'} maior presente! Mas se desejar presentear, criamos esta lista com muito carinho.`}
                        />
                        <p className="text-[11px] text-slate-400 mt-1">
                          Se deixar em branco, o texto padrão será exibido.
                        </p>
                      </div>
                    </div>

                    {/* Theme Color Palette */}
                    <div className="pt-5 border-t border-slate-200 space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                            <Palette className="w-4 h-4 text-[#ef007e]" />
                            Cor do Tema do Site
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Escolha uma paleta pronta ou defina uma cor personalizada para botões, ícones e destaques.
                          </p>
                        </div>
                        <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-1 rounded-full shrink-0">
                          {getResolvedTheme(settingsForm.themeColor).name}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                        {THEME_PALETTES.map(palette => {
                          const isSelected = getResolvedTheme(settingsForm.themeColor).primary === palette.primary.toLowerCase();
                          return (
                            <button
                              key={palette.id}
                              type="button"
                              onClick={() => setSettingsForm({ ...settingsForm, themeColor: palette.primary })}
                              className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                isSelected
                                  ? 'border-slate-900 ring-2 ring-slate-900/15 bg-slate-50 shadow-xs'
                                  : 'border-slate-200 hover:border-slate-300 bg-white'
                              }`}
                            >
                              <span
                                className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center shadow-inner border border-black/10"
                                style={{ backgroundColor: palette.primary }}
                              >
                                {isSelected && <Check className="w-3.5 h-3.5 text-white drop-shadow-sm" />}
                              </span>
                              <span className="text-xs font-semibold text-slate-700 leading-tight truncate">
                                {palette.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Custom Color Picker + Preview */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5">
                        <div className="flex items-center gap-3">
                          <label className="relative cursor-pointer shrink-0">
                            <input
                              type="color"
                              value={getResolvedTheme(settingsForm.themeColor).primary}
                              onChange={e => setSettingsForm({ ...settingsForm, themeColor: e.target.value })}
                              className="w-10 h-10 rounded-lg border border-slate-300 cursor-pointer p-0.5 bg-white"
                              aria-label="Escolher cor personalizada"
                            />
                          </label>
                          <div>
                            <p className="text-xs font-semibold text-slate-700">Cor personalizada</p>
                            <p className="text-[11px] font-mono text-slate-500 uppercase">
                              {getResolvedTheme(settingsForm.themeColor).primary}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            className="text-xs font-semibold px-3 py-1.5 rounded-full"
                            style={{
                              backgroundColor: getResolvedTheme(settingsForm.themeColor).soft,
                              color: getResolvedTheme(settingsForm.themeColor).primary,
                              border: `1px solid ${getResolvedTheme(settingsForm.themeColor).border}`,
                            }}
                          >
                            Prévia
                          </span>
                          <span
                            className="text-xs font-semibold px-3.5 py-1.5 rounded-full text-white shadow-sm"
                            style={{ backgroundColor: getResolvedTheme(settingsForm.themeColor).primary }}
                          >
                            Confirmar
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Per-Section Font Configuration */}
                    <div className="pt-5 border-t border-slate-200 space-y-4">
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div>
                          <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                            <Type className="w-4 h-4 text-[#ef007e]" />
                            Fontes por Seção
                          </h3>
                          <p className="text-xs text-slate-500 mt-0.5">
                            Pesquise e escolha uma fonte diferente para cada seção (ex.: Calibri, Times New Roman, Playfair Display, Great Vibes).
                          </p>
                        </div>
                        {Object.keys(settingsForm.sectionFonts || {}).length > 0 && (
                          <button
                            type="button"
                            onClick={() => setSettingsForm({ ...settingsForm, sectionFonts: {} })}
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer self-start shrink-0"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            Restaurar padrão
                          </button>
                        )}
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3.5">
                        {SECTION_FONT_CONFIG.map(section => (
                          <div key={section.key}>
                            <FontSelect
                              label={section.label}
                              description={section.description}
                              value={settingsForm.sectionFonts?.[section.key]}
                              defaultValue={section.defaultFont}
                              sample={section.key === 'title' ? (settingsForm.title || section.sample) : section.sample}
                              onChange={(fontName) => {
                                const nextFonts = { ...(settingsForm.sectionFonts || {}) };
                                if (fontName === section.defaultFont) {
                                  delete nextFonts[section.key];
                                } else {
                                  nextFonts[section.key] = fontName;
                                }
                                setSettingsForm({ ...settingsForm, sectionFonts: nextFonts });
                              }}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </form>

              {/* Footer Actions */}
              <div className="p-4 sm:p-6 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
                <button 
                  type="button" 
                  onClick={() => setSettingsStep(Math.max(1, settingsStep - 1))}
                  className={`px-4 py-2 font-medium rounded-lg transition-colors ${settingsStep > 1 ? 'text-slate-700 hover:bg-slate-200' : 'invisible'}`}
                >
                  Voltar
                </button>
                
                {settingsStep < 3 ? (
                  <button 
                    type="button" 
                    onClick={() => setSettingsStep(settingsStep + 1)}
                    className="px-6 py-2 bg-slate-900 text-white rounded-lg font-medium hover:bg-slate-800 transition-colors"
                  >
                    Continuar
                  </button>
                ) : (
                  <button 
                    type="button" 
                    onClick={handleSettingsSave}
                    className="px-6 py-2 bg-[#ef007e] text-white rounded-lg font-medium hover:bg-[#d9006f] transition-colors"
                  >
                    Salvar Alterações
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
