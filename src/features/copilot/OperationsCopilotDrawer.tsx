import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Compass,
  Loader2,
  Lock,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import { hasCapability } from '../../security/permissions';
import { UserRole } from '../../types/database';
import { Vessel3DInspectorDrawer } from '../maritime/vessel3d/Vessel3DInspectorDrawer';
import {
  ActionTriggersGrid,
  CargoMatchesCard,
  FleetBreakdownCard,
  FreightEstimateTableCard,
  StructuredBriefCard,
} from './CopilotResultCards';
import { InlandQuotePanel, type InlandQuoteDefaults } from './InlandQuotePanel';
import { runGroundedCopilotQuery } from './copilotQueryEngine';
import type {
  CopilotActionTrigger,
  CopilotChatMessage,
  CopilotConversationContext,
  CopilotRecommendedAction,
} from './copilotTypes';

interface OperationsCopilotDrawerProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}

interface PromptSuggestion {
  id: string;
  en: string;
  ar: string;
}

const STAFF_PROMPTS: PromptSuggestion[] = [
  {
    id: 'p-vessels',
    en: 'How many vessels are currently in port? Break down by type, origin, flag, and berth status.',
    ar: 'كم عدد السفن الموجودة حالياً في الميناء؟ مع التصنيف حسب النوع والمنشأ والعلم وحالة الأرصفة.',
  },
  {
    id: 'p-container-sanaa',
    en: "Locate container MSCU4829104, check its clearance stage, and estimate delivery cost to Sana'a.",
    ar: 'أين تقع الحاوية MSCU4829104 وما مرحلة تخليصها وتكلفة نقلها البري إلى صنعاء؟',
  },
  {
    id: 'p-hold-bl',
    en: 'Check clearance status and next actions for B/L BL-MSK-ADN-260884.',
    ar: 'ما حالة التخليص الجمركي والخطوة التالية لبوليصة الشحن BL-MSK-ADN-260884؟',
  },
  {
    id: 'p-freight-taiz',
    en: 'Estimate inland freight and customs handling for a 40ft reefer (24 MT) foodstuffs container to Taiz and Mukalla.',
    ar: 'قدّر تكلفة النقل البري والتخليص لحاوية مبردة 40 قدم (24 طن) مواد غذائية إلى تعز والمكلا.',
  },
];

const PUBLIC_PROMPTS: PromptSuggestion[] = [
  {
    id: 'pub-vessels',
    en: 'How many vessels are currently in Port of Aden by type and berth status?',
    ar: 'كم عدد السفن الحالية في ميناء عدن حسب النوع وحالة الرسو؟',
  },
  {
    id: 'pub-track',
    en: 'Track public shipment status for BL-MSK-ADN-260884.',
    ar: 'تتبع الحالة العامة لبوليصة الشحن BL-MSK-ADN-260884.',
  },
  {
    id: 'pub-freight',
    en: "Estimate inland transport and terminal handling fees for a 40ft container from Aden to Sana'a and Taiz.",
    ar: 'قدّر تكلفة النقل البري ومناولة المحطة لحاوية 40 قدم من عدن إلى صنعاء وتعز.',
  },
];

function getRoleAwareSuggestions(role: UserRole, isPublicSafe: boolean): PromptSuggestion[] {
  if (isPublicSafe) return PUBLIC_PROMPTS;

  if (role === UserRole.VESSEL_OPS) {
    return [
      STAFF_PROMPTS[0],
      {
        id: 'vo-berths',
        en: 'Which berths are currently available and which vessels need berth allocation?',
        ar: 'ما هي الأرصفة المتاحة حالياً وما السفن التي تنتظر تخصيص رصيف؟',
      },
      {
        id: 'vo-vessel',
        en: 'Show live status and voyages for MV Maersk Aden.',
        ar: 'عرض الحالة الحالية والرحلات لسفينة ميرسك عدن.',
      },
    ];
  }

  if (role === UserRole.CARGO_OPS) {
    return [
      {
        id: 'co-container',
        en: 'Locate container MSCU4829104 yard block coordinates and terminal slot.',
        ar: 'أين تقع الحاوية MSCU4829104 وإحداثياتها في ساحة المحطة؟',
      },
      {
        id: 'co-warehouses',
        en: 'Show warehouse occupancy and reefer storage yards across Aden terminals.',
        ar: 'عرض إشغال المستودعات وساحات الحاويات المبردة في محطات عدن.',
      },
      STAFF_PROMPTS[3],
    ];
  }

  if (role === UserRole.FINANCE_OFFICER) {
    return [
      {
        id: 'fin-dues',
        en: 'Which shipments are awaiting customs duties or port dues payment?',
        ar: 'ما هي الشحنات التي تنتظر سداد الرسوم الجمركية والمينائية؟',
      },
      {
        id: 'fin-reports',
        en: 'Open port financial reports and billing analytics.',
        ar: 'فتح التقارير المالية وتحليلات الفوترة للميناء.',
      },
      STAFF_PROMPTS[2],
    ];
  }

  if (role === UserRole.TRADER_IMPORTER) {
    return [
      STAFF_PROMPTS[1],
      {
        id: 'tr-my-shipments',
        en: 'Show clearance progress and delivery status for my company shipments.',
        ar: 'عرض مراحل التخليص وحالة التسليم لشحنات مؤسستي.',
      },
      STAFF_PROMPTS[3],
    ];
  }

  return STAFF_PROMPTS;
}

export function OperationsCopilotDrawer({
  open,
  onOpen,
  onClose,
}: OperationsCopilotDrawerProps) {
  const { localize, locale } = useLocale();
  const { role, roleDefinition, user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  const isPublicPortalRoute = pathname.startsWith('/portal');
  const isPublicSafe = role === UserRole.PUBLIC_VISITOR || isPublicPortalRoute;

  const [messages, setMessages] = useState<CopilotChatMessage[]>([]);
  const [conversationContext, setConversationContext] = useState<CopilotConversationContext>({});
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [activeQuoteDefaults, setActiveQuoteDefaults] = useState<InlandQuoteDefaults | null>(null);
  const [vessel3dId, setVessel3dId] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const session: RlsSessionContext = useMemo(
    () => ({
      role,
      userId: user.uid,
      organizationId: user.organizationId,
    }),
    [role, user.uid, user.organizationId]
  );

  // Reset conversation cleanly when RBAC role or public-portal boundary changes so no privileged cards leak across role switches
  useEffect(() => {
    setMessages([]);
    setConversationContext({});
    setActiveQuoteDefaults(null);
  }, [role, isPublicPortalRoute]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !vessel3dId) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.clearTimeout(focusTimer);
    };
  }, [open, vessel3dId, onClose]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const sendQuery = useCallback(
    async (rawText: string) => {
      const question = rawText.trim();
      if (!question || isLoading) return;

      const userMsg: CopilotChatMessage = {
        id: `usr-${Date.now()}`,
        role: 'user',
        timestamp: new Date().toISOString(),
        text: question,
      };

      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setActiveQuoteDefaults(null);
      setIsLoading(true);

      try {
        // Built-in smart query parser, intent engine, RLS database query, and bilingual 3-part synthesizer
        const grounded = await runGroundedCopilotQuery(question, {
          session,
          locale,
          prevContext: conversationContext,
          isPublicPortalRoute,
        });

        setConversationContext(grounded.nextContext);

        const assistantMsg: CopilotChatMessage = {
          id: `ast-${Date.now()}`,
          role: 'assistant',
          timestamp: new Date().toISOString(),
          text: grounded.structured.dataBrief,
          intent: grounded.intent,
          isPublicSafe: grounded.isPublicSafe,
          structured: grounded.structured,
          fleetSummary: grounded.fleetSummary,
          cargoMatches: grounded.cargoMatches,
          freightEstimates: grounded.freightEstimates,
          actions: grounded.actions,
        };

        setMessages((prev) => [...prev, assistantMsg]);
      } catch (dbErr) {
        const errText =
          dbErr instanceof Error
            ? dbErr.message
            : localize('Unable to query port database.', 'تعذر الاستعلام من قاعدة بيانات الميناء.');
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'assistant',
            timestamp: new Date().toISOString(),
            text: '',
            aiError: errText,
          },
        ]);
      } finally {
        setIsLoading(false);
      }
    },
    [isLoading, session, locale, conversationContext, isPublicPortalRoute, localize]
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendQuery(input);
  };

  const handleActionTrigger = (action: CopilotActionTrigger | CopilotRecommendedAction) => {
    if (action.kind === 'run_prompt' && action.promptText) {
      void sendQuery(action.promptText);
      return;
    }

    if (action.kind === 'open_3d_visualizer' && action.vesselId) {
      setVessel3dId(action.vesselId);
      return;
    }

    if (action.kind === 'request_transport_quote' && action.freightDefaults) {
      setActiveQuoteDefaults(action.freightDefaults);
      return;
    }

    if (action.route) {
      onClose();
      navigate(action.route);
    }
  };

  const suggestions = useMemo(
    () => getRoleAwareSuggestions(role, isPublicSafe),
    [role, isPublicSafe]
  );

  return (
    <>
      {/* Floating Copilot Command Launcher */}
      {!open && (
        <button
          type="button"
          onClick={onOpen}
          aria-label={localize('Open Operations Copilot', 'فتح المساعد التشغيلي الذكي')}
          className="fixed bottom-5 end-5 z-40 inline-flex items-center gap-2.5 rounded-full border border-primary/50 bg-card px-4 py-2.5 text-xs font-semibold text-foreground shadow-xl transition-all hover:border-primary hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary text-primary-foreground">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <span className="whitespace-nowrap">
            {localize('Operations Copilot', 'المساعد التشغيلي')}
          </span>
          <kbd
            dir="ltr"
            className="hidden sm:inline-flex items-center rounded border border-border bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted-foreground"
          >
            ⌘J
          </kbd>
        </button>
      )}

      {/* Slide-Over Copilot Drawer */}
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[1px]">
          <div
            className="fixed inset-0"
            aria-hidden="true"
            onClick={onClose}
          />
          <aside
            role="dialog"
            aria-modal="true"
            aria-label={localize('Conversational Operations Copilot', 'المساعد التشغيلي التفاعلي')}
            className="relative z-10 flex h-full w-full max-w-2xl flex-col border-s border-border bg-background shadow-2xl"
          >
            {/* Header */}
            <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-3.5 sm:px-5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
                  <Compass className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-semibold text-foreground">
                    {localize('ADEN Operations Copilot', 'المساعد التشغيلي لميناء عدن')}
                  </h2>
                  <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                    {isPublicSafe ? (
                      <>
                        <Lock className="h-3 w-3 text-primary shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {localize(
                            'Public Portal Mode · Commercial & financial fields masked',
                            'وضع البوابة العامة · البيانات التجارية والمالية محجوبة'
                          )}
                        </span>
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-3 w-3 text-status-nominal shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {localize(
                            `RBAC Active: ${roleDefinition.labelEn}`,
                            `صلاحية الجلسة: ${roleDefinition.labelAr}`
                          )}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMessages([]);
                      setConversationContext({});
                      setActiveQuoteDefaults(null);
                    }}
                    title={localize('Reset conversation', 'محادثة جديدة')}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={localize('Close copilot', 'إغلاق المساعد')}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-border bg-background text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </header>

            {/* Message Thread */}
            <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-5 space-y-4">
              {messages.length === 0 ? (
                <div className="space-y-4 py-3">
                  <div className="rounded-xl border border-border bg-card p-4">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
                      {localize('Maritime & Logistics Intelligence', 'الاستخبارات البحرية واللوجستية')}
                    </p>
                    <h3 className="mt-1 text-base font-semibold text-foreground">
                      {localize(
                        'Query live vessels, containers, customs stages, and inland freight costs',
                        'استعلم عن السفن والحاويات ومراحل التخليص وتكاليف النقل البري مباشرة'
                      )}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                      {localize(
                        'Every response queries live RBAC-scoped port records and returns a 3-part brief with interactive actions to allocate berths, open the 3D Cargo Visualizer, estimate Aden inland corridors, or jump directly to Clearance and Delivery Orders.',
                        'كل إجابة تستعلم مباشرة من سجلات الميناء وفق صلاحيات دورك، وتعرض ملخصاً من 3 أجزاء مع إجراءات تفاعلية لتخصيص الأرصفة أو فتح عارض الشحن 3D أو تقدير النقل البري أو الانتقال للتخليص وأذونات التسليم.'
                      )}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {localize('Suggested Operational Queries', 'استعلامات تشغيلية مقترحة')}
                    </div>
                    <div className="grid grid-cols-1 gap-2">
                      {suggestions.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => void sendQuery(locale === 'ar' ? s.ar : s.en)}
                          className="rounded-lg border border-border bg-card px-3.5 py-2.5 text-start text-xs text-foreground transition-colors hover:border-primary/60 hover:bg-secondary"
                        >
                          {locale === 'ar' ? s.ar : s.en}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[85%] rounded-xl rounded-ee-sm bg-primary px-3.5 py-2.5 text-xs font-medium text-primary-foreground shadow-sm">
                          {msg.text}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div key={msg.id} className="space-y-2.5">
                      {msg.aiError && (
                        <div
                          role="alert"
                          className="flex items-start gap-2 rounded-lg border border-status-warning/50 bg-status-warning/10 px-3.5 py-2.5 text-xs text-foreground"
                        >
                          <AlertTriangle
                            className="mt-0.5 h-4 w-4 shrink-0 text-status-warning"
                            aria-hidden="true"
                          />
                          <span>{msg.aiError}</span>
                        </div>
                      )}

                      {msg.structured && (
                        <StructuredBriefCard
                          brief={msg.structured}
                          onTrigger={handleActionTrigger}
                          isPermissionDenied={msg.intent === 'permission_denied'}
                        />
                      )}

                      {msg.fleetSummary && <FleetBreakdownCard summary={msg.fleetSummary} />}

                      {msg.cargoMatches && msg.cargoMatches.length > 0 && (
                        <CargoMatchesCard matches={msg.cargoMatches} />
                      )}

                      {msg.freightEstimates && msg.freightEstimates.length > 0 && (
                        <FreightEstimateTableCard estimates={msg.freightEstimates} />
                      )}

                      {msg.actions &&
                        msg.actions.length > 0 &&
                        (!msg.structured || msg.structured.recommendedNextActions.length === 0) && (
                          <ActionTriggersGrid
                            actions={msg.actions}
                            onTrigger={handleActionTrigger}
                          />
                        )}
                    </div>
                  );
                })
              )}

              {isLoading && (
                <div className="flex items-center gap-2.5 rounded-lg border border-border bg-card px-3.5 py-3 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                  <span>
                    {localize(
                      'Querying port database, calculating logistics tariffs, and synthesizing brief...',
                      'جاري الاستعلام من قاعدة بيانات الميناء وحساب تكاليف النقل وتجهيز الملخص...'
                    )}
                  </span>
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>

            {/* Optional Interactive Inland Transport Quote Drawer */}
            {activeQuoteDefaults && (
              <InlandQuotePanel
                defaults={activeQuoteDefaults}
                isPublicSafe={isPublicSafe}
                onClose={() => setActiveQuoteDefaults(null)}
                onQuoteSubmitted={(summaryEn, summaryAr) => {
                  setMessages((prev) => [
                    ...prev,
                    {
                      id: `qt-${Date.now()}`,
                      role: 'assistant',
                      timestamp: new Date().toISOString(),
                      text: locale === 'ar' ? summaryAr : summaryEn,
                      structured: {
                        dataBrief: locale === 'ar' ? summaryAr : summaryEn,
                        operationalAndCostInsight: localize(
                          'Transport dispatch quote has been logged with estimated corridor transit, terminal handling, and customs facilitation costs.',
                          'تم توثيق طلب تسعير النقل البري متضمناً تقدير المسار البري ومناولة المحطة وتكاليف التخليص.'
                        ),
                        recommendedNextActions: (() => {
                          const postQuoteActions: CopilotRecommendedAction[] = [];
                          if (!isPublicSafe && hasCapability(role, 'canViewClearance')) {
                            postQuoteActions.push({
                              id: `qt-clearance-${Date.now()}`,
                              label: localize(
                                'Verify Customs Clearance Readiness',
                                'التحقق من جاهزية التخليص الجمركي'
                              ),
                              kind: 'proceed_clearance',
                              emphasis: 'primary',
                              route: '/clearance',
                            });
                          }
                          if (!isPublicSafe && hasCapability(role, 'canViewDeliveryOrders')) {
                            postQuoteActions.push({
                              id: `qt-do-${Date.now()}`,
                              label: localize(
                                'Open Delivery Orders Desk',
                                'فتح مكتب أذونات التسليم'
                              ),
                              kind: 'issue_delivery_order',
                              emphasis: postQuoteActions.length === 0 ? 'primary' : 'secondary',
                              route: '/delivery-orders',
                            });
                          }
                          if (postQuoteActions.length === 0 && hasCapability(role, 'canViewTrackingMap')) {
                            postQuoteActions.push({
                              id: `qt-track-${Date.now()}`,
                              label: localize(
                                'Open Maritime Tracking Map',
                                'فتح خريطة التتبع البحري'
                              ),
                              kind: 'navigate',
                              emphasis: 'primary',
                              route: isPublicSafe ? '/tracking?public=1' : '/tracking',
                            });
                          }
                          return postQuoteActions;
                        })(),
                      },
                    },
                  ]);
                }}
              />
            )}

            {/* Input Composer */}
            <form
              onSubmit={handleSubmit}
              className="border-t border-border bg-card px-4 py-3 sm:px-5"
            >
              <div className="flex items-center gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  disabled={isLoading}
                  placeholder={localize(
                    "Ask about vessels in port, container/B/L status, or freight cost to Sana'a, Taiz, Mukalla...",
                    'اسأل عن السفن في الميناء أو حالة حاوية/بوليصة أو تكلفة النقل إلى صنعاء وتعز والمكلا...'
                  )}
                  className="flex-1 rounded-lg border border-input bg-background px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-ring/40 disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={isLoading || !input.trim()}
                  aria-label={localize('Send query', 'إرسال الاستعلام')}
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0'
                  )}
                >
                  <Send className="h-3.5 w-3.5 rtl:-scale-x-100" aria-hidden="true" />
                  <span className="hidden sm:inline">{localize('Ask', 'إرسال')}</span>
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}

      {/* Embedded 3D Vessel Cargo Visualizer launched directly from Copilot vessel/cargo actions */}
      <Vessel3DInspectorDrawer
        isOpen={Boolean(vessel3dId)}
        vesselId={vessel3dId}
        isPublicSafe={isPublicSafe}
        onClose={() => setVessel3dId(null)}
      />
    </>
  );
}
