import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Activity,
  Briefcase,
  Cable,
  Camera,
  Database,
  FileDown,
  FileText,
  HardDrive,
  LayoutDashboard,
  LogIn,
  LogOut,
  Map as MapIcon,
  Menu,
  Network,
  Printer,
  Save,
  Share2,
  X,
} from 'lucide-react';
import { calculateProject } from './engine/calculations';
import {
  createNewProject,
  createSampleProject,
  makeId,
  REFERENCE_EQUIPMENT_CATALOG,
} from './engine/defaults';
import { auth, googleProvider, testConnection } from './lib/firebase';
import { loadCompanyProfile, saveCompanyProfile } from './lib/companyStore';
import { loadFloorPlanBackground } from './lib/floorPlanBgStore';
import {
  getFloorPlanSheets,
  hasFloorPlanSheetContent,
} from './lib/floorPlanUtils';
import {
  exportCommercialProposalPdf,
  exportFloorPlanPdf,
  exportTechnicalReportPdf,
  exportUnifiedPdf,
  type FloorPlanPdfEntry,
} from './lib/pdfExport';
import { exportFullProjectBundle, importFullProjectBundle } from './lib/projectBackup';
import {
  listClients,
  listEquipment,
  listPriceCatalog,
  listProjects,
  listProposals,
  removeClient,
  removeEquipmentItem,
  removePriceCatalogItem,
  removeProject,
  saveClient,
  saveEquipmentItem,
  savePriceCatalogItem,
  saveProject,
  saveProjectLocal,
  saveProposal,
} from './lib/repository';
import type {
  ClientRecord,
  CommercialLineItem,
  CompanyProfile,
  EquipmentCatalogItem,
  PriceCatalogItem,
  ProjectRecord,
  ProposalRecord,
} from './types/project';
import { AppErrorBoundary, btnPrimaryCls, btnSecondaryCls } from './components/shared/UiPrimitives';
import { FloorPlanExportSvg } from './components/shared/FloorPlanExportSvg';
import { PdfExportModal, type PdfSectionsSelection } from './components/shared/PdfExportModal';
import { OverviewModule } from './components/modules/OverviewModule';
import { ProjectInfoModule } from './components/modules/ProjectInfoModule';
import { CamerasModule } from './components/modules/CamerasModule';
import { CablingPoeModule } from './components/modules/CablingPoeModule';
import { SwitchesNetworkModule } from './components/modules/SwitchesNetworkModule';
import { StorageModule } from './components/modules/StorageModule';
import { TopologyModule, TopologySvgCanvas } from './components/modules/TopologyModule';
import { SmartPlanModule } from './components/modules/SmartPlanModule';
import { DiagnosticsModule } from './components/modules/DiagnosticsModule';
import { CommercialModule } from './components/modules/CommercialModule';
import { DatabaseModule } from './components/modules/DatabaseModule';

type TabId =
  | 'overview'
  | 'project'
  | 'cameras'
  | 'cabling'
  | 'switches'
  | 'storage'
  | 'topology'
  | 'smartplan'
  | 'diagnostics'
  | 'commercial'
  | 'database';

const NAV_ITEMS: { id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Visão Geral', icon: LayoutDashboard },
  { id: 'project', label: 'Projeto & Cliente', icon: FileText },
  { id: 'cameras', label: 'Câmeras IP', icon: Camera },
  { id: 'cabling', label: 'Cabeamento & PoE', icon: Cable },
  { id: 'switches', label: 'Switches & Rede', icon: Network },
  { id: 'storage', label: 'Armazenamento & NVR', icon: HardDrive },
  { id: 'topology', label: 'Topologia', icon: Share2 },
  { id: 'smartplan', label: 'NDS Smart Plan', icon: MapIcon },
  { id: 'diagnostics', label: 'Diagnóstico', icon: Activity },
  { id: 'commercial', label: 'Comercial NDS', icon: Briefcase },
  { id: 'database', label: 'Banco de Dados', icon: Database },
];

function WorkspaceShell() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [projects, setProjects] = useState<ProjectRecord[]>([createSampleProject('local')]);
  const [activeProject, setActiveProject] = useState<ProjectRecord>(() => createSampleProject('local'));
  const [clients, setClients] = useState<ClientRecord[]>([]);
  const [userEquipment, setUserEquipment] = useState<EquipmentCatalogItem[]>([]);
  const [priceCatalog, setPriceCatalog] = useState<PriceCatalogItem[]>([]);
  const [companyProfile, setCompanyProfile] = useState<CompanyProfile>(() => loadCompanyProfile());
  const [proposals, setProposals] = useState<ProposalRecord[]>([]);

  const [loadingData, setLoadingData] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [pdfCenterOpen, setPdfCenterOpen] = useState(false);
  const [sheetBgMap, setSheetBgMap] = useState<Record<string, string>>({});

  const topologySvgRef = useRef<SVGSVGElement | null>(null);
  const offscreenTopoRef = useRef<SVGSVGElement | null>(null);
  const offscreenFloorPlanRefs = useRef<Record<string, SVGSVGElement | null>>({});
  const localAutosaveTimerRef = useRef<number | null>(null);
  const cloudAutosaveTimerRef = useRef<number | null>(null);
  const pendingSaveRef = useRef<ProjectRecord | null>(null);
  const projectsRef = useRef<ProjectRecord[]>(projects);
  const activeProjectIdRef = useRef<string>(activeProject.id);

  const floorPlanSheetIdsKey = useMemo(
    () => getFloorPlanSheets(activeProject.floorPlan).map((s) => s.id).join('|'),
    [activeProject.floorPlan]
  );

  const refreshAllSheetBackgrounds = useCallback(async (proj: ProjectRecord) => {
    const sheets = getFloorPlanSheets(proj.floorPlan);
    const entries = await Promise.all(
      sheets.map(async (s, idx) => {
        try {
          const data = await loadFloorPlanBackground(proj.id, s.id, idx === 0);
          return [s.id, data] as const;
        } catch {
          return [s.id, null] as const;
        }
      })
    );
    const map: Record<string, string> = {};
    entries.forEach(([id, data]) => {
      if (data) map[id] = data;
    });
    return map;
  }, []);

  useEffect(() => {
    projectsRef.current = projects;
  }, [projects]);

  useEffect(() => {
    activeProjectIdRef.current = activeProject.id;
    let alive = true;
    refreshAllSheetBackgrounds(activeProject).then((map) => {
      if (alive) setSheetBgMap(map);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProject.id, floorPlanSheetIdsKey, refreshAllSheetBackgrounds]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3200);
  }, []);

  const getFriendlyAuthError = useCallback((code?: string): string => {
    switch (code) {
      case 'auth/popup-closed-by-user':
        return 'Login cancelado. Você pode continuar usando o app normalmente no modo local.';
      case 'auth/popup-blocked':
      case 'auth/cancelled-popup-request':
      case 'auth/operation-not-supported-in-this-environment':
        return 'O navegador bloqueou a janela de login. Abra o app em uma nova aba ou continue no modo local.';
      case 'auth/unauthorized-domain':
        return 'Este domínio ainda não está autorizado para login Google. Verifique os domínios autorizados no Firebase (ex.: nds-smart-design.vercel.app) — o modo local segue liberado.';
      case 'auth/network-request-failed':
        return 'Sem conexão para autenticar com o Google. Você pode continuar trabalhando no modo local.';
      default:
        return 'Não foi possível entrar com o Google agora. Você pode continuar usando o app normalmente no modo local.';
    }
  }, []);

  // Boot Firebase connectivity check, redirect result handler & auth listener
  useEffect(() => {
    testConnection();
    getRedirectResult(auth)
      .then((res) => {
        if (res?.user) {
          notify('Conectado com Google — sincronização em nuvem ativada.');
        }
      })
      .catch((err) => {
        const code = (err as { code?: string })?.code;
        console.warn('Redirect sign-in error:', code || err);
        notify(getFriendlyAuthError(code));
      });
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return unsub;
  }, [getFriendlyAuthError, notify]);

  // Load workspace records (Firestore when authenticated, localStorage otherwise)
  useEffect(() => {
    if (!authReady) return;
    let alive = true;
    setLoadingData(true);

    const uid = user?.uid ?? null;
    Promise.all([
      listProjects(uid),
      listClients(uid),
      listEquipment(uid),
      listProposals(uid),
      listPriceCatalog(uid),
    ])
      .then(async ([prjs, cls, eqs, props, prices]) => {
        if (!alive) return;
        let resolvedProjects = prjs;
        if (resolvedProjects.length === 0) {
          const sample = createSampleProject(uid || 'local');
          resolvedProjects = [sample];
        }
        let resolvedClients = cls;
        const primary = resolvedProjects[0];
        if (primary && (primary.clientName.trim() || primary.companyName.trim())) {
          const norm = (s: string) => s.trim().toLowerCase();
          const cName = primary.clientName.trim();
          const cComp = primary.companyName.trim();
          const existing =
            (primary.clientId ? resolvedClients.find((c) => c.id === primary.clientId) : undefined) ||
            resolvedClients.find(
              (c) => norm(c.name) === norm(cName || cComp) && norm(c.company) === norm(cComp)
            );
          if (!existing) {
            const now = new Date().toISOString();
            const autoClient: ClientRecord = {
              id: makeId('cli'),
              ownerId: uid || 'local',
              name: cName || cComp,
              company: cComp,
              email: '',
              phone: '',
              address: primary.address.trim(),
              notes: `Sincronizado automaticamente do projeto "${primary.projectTitle}".`,
              createdAtIso: now,
              updatedAtIso: now,
            };
            try {
              const savedClient = await saveClient(uid, autoClient, true);
              resolvedClients = [savedClient, ...resolvedClients];
              resolvedProjects = resolvedProjects.map((p, i) =>
                i === 0 ? { ...p, clientId: savedClient.id } : p
              );
            } catch (syncErr) {
              console.warn('Falha ao registrar cliente automático:', syncErr);
            }
          } else if (primary.clientId !== existing.id) {
            resolvedProjects = resolvedProjects.map((p, i) =>
              i === 0 ? { ...p, clientId: existing.id } : p
            );
          }
        }
        setProjects(resolvedProjects);
        setActiveProject(resolvedProjects[0]);
        setClients(resolvedClients);
        setUserEquipment(eqs);
        setProposals(props);
        setPriceCatalog(prices);
        setDirty(false);
      })
      .catch((err) => {
        console.error(err);
        if (alive) notify('Falha ao carregar registros. Verifique sua conexão.');
      })
      .finally(() => {
        if (alive) setLoadingData(false);
      });

    return () => {
      alive = false;
    };
  }, [authReady, user?.uid, notify]);

  // Live engineering calculation engine
  const calc = useMemo(() => calculateProject(activeProject), [activeProject]);

  // Combined reference + user equipment catalog
  const combinedCatalog: EquipmentCatalogItem[] = useMemo(() => {
    const refs: EquipmentCatalogItem[] = REFERENCE_EQUIPMENT_CATALOG.map((r) => ({
      ...r,
      ownerId: 'system',
      createdAtIso: '',
      updatedAtIso: '',
    }));
    return [...userEquipment, ...refs];
  }, [userEquipment]);

  const catalogCameras = useMemo(() => combinedCatalog.filter((c) => c.category === 'camera'), [combinedCatalog]);
  const catalogSwitches = useMemo(() => combinedCatalog.filter((c) => c.category === 'switch'), [combinedCatalog]);
  const catalogNvrs = useMemo(() => combinedCatalog.filter((c) => c.category === 'nvr'), [combinedCatalog]);

  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);

  const syncClientFromProject = useCallback(
    async (proj: ProjectRecord, notifyOnResult = false): Promise<string | null> => {
      const name = proj.clientName.trim();
      const company = proj.companyName.trim();
      const address = proj.address.trim();
      if (!name && !company) {
        if (notifyOnResult) notify('Preencha o nome do cliente ou da empresa antes de sincronizar.');
        return null;
      }

      const uid = user?.uid ?? null;
      const now = new Date().toISOString();
      const norm = (s: string) => s.trim().toLowerCase();

      const existing =
        (proj.clientId ? clients.find((c) => c.id === proj.clientId) : undefined) ||
        clients.find(
          (c) => norm(c.name) === norm(name || company) && norm(c.company) === norm(company)
        );

      if (existing) {
        const changed =
          existing.name !== (name || company) ||
          existing.company !== company ||
          (address && existing.address !== address);
        if (changed) {
          const updated: ClientRecord = {
            ...existing,
            name: name || existing.name,
            company,
            address: address || existing.address,
            updatedAtIso: now,
          };
          const savedClient = await saveClient(uid, updated, false);
          setClients((prev) => prev.map((c) => (c.id === savedClient.id ? savedClient : c)));
          if (notifyOnResult) notify('Cliente atualizado na aba Clientes do Banco de Dados.');
        } else if (notifyOnResult) {
          notify('Cliente já está sincronizado com o Banco de Dados.');
        }
        return existing.id;
      }

      const created: ClientRecord = {
        id: makeId('cli'),
        ownerId: uid || 'local',
        name: name || company,
        company,
        email: '',
        phone: '',
        address,
        notes: `Criado automaticamente a partir do projeto "${proj.projectTitle}".`,
        createdAtIso: now,
        updatedAtIso: now,
      };
      const savedClient = await saveClient(uid, created, true);
      setClients((prev) => [savedClient, ...prev]);
      if (notifyOnResult) notify('Novo cliente salvo na aba Clientes do Banco de Dados.');
      return savedClient.id;
    },
    [clients, notify, user?.uid]
  );

  const persistCurrentProject = useCallback(
    async (proj: ProjectRecord, silent = false) => {
      setSaving(true);
      try {
        const uid = user?.uid ?? null;
        let projectToSave = proj;
        if (!silent && (proj.clientName.trim() || proj.companyName.trim())) {
          try {
            const syncedClientId = await syncClientFromProject(proj, false);
            if (syncedClientId && syncedClientId !== proj.clientId) {
              projectToSave = { ...proj, clientId: syncedClientId };
              if (activeProjectIdRef.current === proj.id) {
                setActiveProject((prev) =>
                  prev.id === proj.id ? { ...prev, clientId: syncedClientId } : prev
                );
              }
            }
          } catch (clientErr) {
            console.warn('Falha ao sincronizar cliente:', clientErr);
          }
        }
        const exists = projectsRef.current.some((p) => p.id === projectToSave.id);
        const saved = await saveProject(uid, projectToSave, !exists);
        setProjects((prev) => {
          const idx = prev.findIndex((p) => p.id === saved.id);
          return idx >= 0 ? prev.map((p, i) => (i === idx ? saved : p)) : [saved, ...prev];
        });
        if (pendingSaveRef.current?.id === saved.id) {
          pendingSaveRef.current = null;
        }
        if (activeProjectIdRef.current === saved.id) {
          setDirty(false);
        }
        const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        setLastSavedAt(hora);
        if (!silent) {
          notify(
            uid
              ? `Projeto completo salvo na nuvem às ${hora} (câmeras, cabeamento, switches, NVR, planta, comercial e cliente).`
              : `Projeto completo salvo neste navegador às ${hora} (câmeras, cabeamento, switches, NVR, planta, comercial e cliente).`
          );
        }
      } catch (err) {
        console.error(err);
        notify('Não foi possível salvar o projeto agora.');
      } finally {
        setSaving(false);
      }
    },
    [notify, syncClientFromProject, user?.uid]
  );

  const clearAutosaveTimers = useCallback(() => {
    if (localAutosaveTimerRef.current) {
      window.clearTimeout(localAutosaveTimerRef.current);
      localAutosaveTimerRef.current = null;
    }
    if (cloudAutosaveTimerRef.current) {
      window.clearTimeout(cloudAutosaveTimerRef.current);
      cloudAutosaveTimerRef.current = null;
    }
  }, []);

  const flushPendingSave = useCallback(
    (skipProjectId?: string) => {
      clearAutosaveTimers();
      const pending = pendingSaveRef.current;
      pendingSaveRef.current = null;
      if (!pending || pending.id === skipProjectId) return;
      if (!user?.uid) {
        const saved = saveProjectLocal(pending);
        setProjects((prev) => {
          const idx = prev.findIndex((p) => p.id === saved.id);
          return idx >= 0 ? prev.map((p, i) => (i === idx ? saved : p)) : [saved, ...prev];
        });
      } else {
        void persistCurrentProject(pending, true);
      }
    },
    [clearAutosaveTimers, persistCurrentProject, user?.uid]
  );

  const handleExportBackup = useCallback(async () => {
    try {
      const fileName = await exportFullProjectBundle(activeProject);
      notify(`Backup completo exportado: ${fileName} (inclui imagem/PDF da planta).`);
    } catch (err) {
      console.error(err);
      notify('Não foi possível exportar o arquivo de backup.');
    }
  }, [activeProject, notify]);

  const handleImportBackup = useCallback(
    async (file: File) => {
      try {
        flushPendingSave();
        const { project: imported, hasBackground, bitrateFixedCount } = await importFullProjectBundle(
          file,
          user?.uid ?? null
        );
        const saved = await saveProject(user?.uid ?? null, imported, true);
        setProjects((prev) => [saved, ...prev]);
        setActiveProject(saved);
        setCompanyProfile(loadCompanyProfile());
        setActiveTab('overview');
        setDirty(false);
        const fixNote =
          bitrateFixedCount > 0 ? ` (${bitrateFixedCount} bitrate(s) corrigido(s) para Mbps)` : '';
        notify(
          hasBackground
            ? `Projeto completo importado com imagem/PDF da planta restaurada.${fixNote}`
            : `Projeto completo importado com sucesso.${fixNote}`
        );
      } catch (err) {
        notify(err instanceof Error ? err.message : 'Erro ao importar arquivo de backup.');
      }
    },
    [notify, user?.uid]
  );

  // Fast 500 ms local autosave + consolidated 1800 ms Firestore sync (protects write quotas while dragging)
  const updateActiveProject = useCallback(
    (updater: (prev: ProjectRecord) => ProjectRecord) => {
      setActiveProject((prev) => {
        const next = updater(prev);
        pendingSaveRef.current = next;
        setDirty(true);

        if (localAutosaveTimerRef.current) window.clearTimeout(localAutosaveTimerRef.current);
        localAutosaveTimerRef.current = window.setTimeout(() => {
          const target = pendingSaveRef.current;
          if (!target || target.id !== next.id) return;
          if (!user?.uid) {
            const saved = saveProjectLocal(target);
            setProjects((curr) => {
              const idx = curr.findIndex((p) => p.id === saved.id);
              return idx >= 0 ? curr.map((p, i) => (i === idx ? saved : p)) : [saved, ...curr];
            });
            pendingSaveRef.current = null;
            if (activeProjectIdRef.current === saved.id) {
              setDirty(false);
              setLastSavedAt(
                new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
              );
            }
          }
        }, 500);

        if (user?.uid) {
          if (cloudAutosaveTimerRef.current) window.clearTimeout(cloudAutosaveTimerRef.current);
          cloudAutosaveTimerRef.current = window.setTimeout(() => {
            const target = pendingSaveRef.current;
            if (target && target.id === next.id) {
              void persistCurrentProject(target, true);
            }
          }, 1800);
        }

        return next;
      });
    },
    [persistCurrentProject, user?.uid]
  );

  useEffect(() => {
    return () => {
      clearAutosaveTimers();
    };
  }, [clearAutosaveTimers]);

  const handleLoginGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Conectado com Google — sincronização em nuvem ativada.');
    } catch (err) {
      const code = (err as { code?: string })?.code;
      const shouldTryRedirect =
        code === 'auth/popup-blocked' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/operation-not-supported-in-this-environment';
      let isInIframe = false;
      try {
        isInIframe = window.self !== window.top;
      } catch {
        isInIframe = true;
      }
      if (shouldTryRedirect && !isInIframe) {
        try {
          notify('Redirecionando para o login Google…');
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirErr) {
          const redirCode = (redirErr as { code?: string })?.code;
          console.warn('Google redirect fallback failed:', redirCode || redirErr);
          notify(getFriendlyAuthError(redirCode));
          return;
        }
      }
      console.warn('Google sign-in failed:', code || err);
      notify(getFriendlyAuthError(code));
    }
  };

  const handleLogout = async () => {
    flushPendingSave();
    await signOut(auth);
    notify('Sessão encerrada. Modo local ativo.');
  };

  const handleNewProject = async () => {
    flushPendingSave();
    const fresh = createNewProject(user?.uid || 'local');
    setActiveProject(fresh);
    setProjects((prev) => [fresh, ...prev]);
    setActiveTab('project');
    await saveProject(user?.uid ?? null, fresh, true);
    setDirty(false);
    notify('Novo projeto criado.');
  };

  const handleDuplicateProject = async (source: ProjectRecord = activeProject) => {
    flushPendingSave();
    const now = new Date().toISOString();
    const copy: ProjectRecord = {
      ...JSON.parse(JSON.stringify(source)),
      id: makeId('prj'),
      projectTitle: `${source.projectTitle} (Cópia)`,
      status: 'Rascunho',
      createdAtIso: now,
      updatedAtIso: now,
    };
    const saved = await saveProject(user?.uid ?? null, copy, true);
    setProjects((prev) => [saved, ...prev]);
    setActiveProject(saved);
    setDirty(false);
    notify('Projeto duplicado.');
  };

  const handleDeleteProject = async (id: string) => {
    flushPendingSave(id);
    await removeProject(user?.uid ?? null, id);
    setProjects((prev) => {
      const next = prev.filter((p) => p.id !== id);
      if (activeProject.id === id && next.length > 0) setActiveProject(next[0]);
      return next;
    });
    notify('Projeto excluído.');
  };

  const handleSyncProjectFromPlan = () => {
    updateActiveProject((prev) => {
      const allCamNodes = getFloorPlanSheets(prev.floorPlan).flatMap((s) =>
        s.nodes.filter((n) => n.type === 'camera')
      );
      // Update switch camera assignments from linked cameras across all sheets
      const updatedSwitches = prev.switches.map((sw) => {
        const linked = allCamNodes.filter((n) => n.switchId === sw.id);
        return linked.length > 0 ? { ...sw, assignedCameraCount: linked.length } : sw;
      });
      // Update camera group quantities only if total placed cameras exceed group total
      const updatedGroups = prev.cameraGroups.map((g) => {
        const placedForGroup = allCamNodes.filter((n) => n.cameraGroupId === g.id).length;
        return placedForGroup > g.quantity ? { ...g, quantity: placedForGroup } : g;
      });
      return {
        ...prev,
        cameraGroups: updatedGroups,
        switches: updatedSwitches,
        cabling: { ...prev.cabling, useSmartPlanDistances: true },
      };
    });
  };

  const handleSaveProposalHistory = async () => {
    const record: ProposalRecord = {
      id: makeId('prop'),
      ownerId: user?.uid || 'local',
      projectId: activeProject.id,
      clientName: activeProject.clientName,
      projectTitle: activeProject.projectTitle,
      planTier: activeProject.commercial.selectedPlan,
      equipmentSubtotal: calc.commercial.equipmentSubtotal,
      servicesSubtotal: calc.commercial.servicesSubtotal,
      totalCost: calc.commercial.baseCost,
      marginPercent: activeProject.commercial.marginPercent,
      discountPercent: activeProject.commercial.discountPercent,
      finalPrice: calc.commercial.finalPrice,
      notes: activeProject.commercial.notes,
      createdAtIso: new Date().toISOString(),
    };
    const saved = await saveProposal(user?.uid ?? null, record);
    setProposals((prev) => [saved, ...prev]);
    notify('Proposta registrada no histórico.');
  };

  const missingPdfFields = useMemo(() => {
    const missing: string[] = [];
    if (!activeProject.clientName.trim()) missing.push('Cliente');
    if (!activeProject.companyName.trim()) missing.push('Empresa');
    if (!activeProject.address.trim()) missing.push('Endereço');
    return missing;
  }, [activeProject.address, activeProject.clientName, activeProject.companyName]);

  const allFloorPlanSheets = useMemo(
    () => getFloorPlanSheets(activeProject.floorPlan),
    [activeProject.floorPlan]
  );

  const nonEmptySheets = useMemo(
    () => allFloorPlanSheets.filter((s) => hasFloorPlanSheetContent(s, sheetBgMap[s.id])),
    [allFloorPlanSheets, sheetBgMap]
  );

  const floorPlanReadyCount = nonEmptySheets.length;
  const hasFloorPlan = floorPlanReadyCount > 0;

  const getFloorPlanPdfEntries = useCallback((): FloorPlanPdfEntry[] => {
    return nonEmptySheets.map((s) => ({
      name: s.name,
      sheet: s,
      svgEl: offscreenFloorPlanRefs.current[s.id] || null,
    }));
  }, [nonEmptySheets]);

  const openPdfCenter = useCallback(() => {
    refreshAllSheetBackgrounds(activeProject).then((map) => setSheetBgMap(map));
    setPdfCenterOpen(true);
  }, [activeProject, refreshAllSheetBackgrounds]);

  const runExportUnifiedPdf = async (sections: PdfSectionsSelection) => {
    setExportingPdf(true);
    try {
      const targetTopo = topologySvgRef.current || offscreenTopoRef.current;
      const entries = getFloorPlanPdfEntries();
      const { exportedFloorPlan, floorPlanCount } = await exportUnifiedPdf({
        project: activeProject,
        calc,
        company: companyProfile,
        sections,
        floorPlanEntries: entries,
        topologySvgEl: targetTopo,
        hasFloorPlan,
      });
      setPdfCenterOpen(false);
      notify(
        sections.floorPlan && !exportedFloorPlan
          ? 'PDF Único gerado (sem página em branco para planta vazia).'
          : floorPlanCount > 1
          ? `PDF Único exportado com ${floorPlanCount} plantas baixas.`
          : 'PDF Único exportado com capa e numeração unificada.'
      );
    } catch (err) {
      console.error(err);
      notify('Erro ao gerar o PDF Único.');
    } finally {
      setExportingPdf(false);
    }
  };

  const runExportSinglePdf = async (docType: 'commercial' | 'floorPlan' | 'technical') => {
    setExportingPdf(true);
    try {
      const entries = getFloorPlanPdfEntries();
      if (docType === 'commercial') {
        await exportCommercialProposalPdf(activeProject, calc, companyProfile);
        notify('Proposta Comercial.pdf exportada.');
      } else if (docType === 'floorPlan') {
        if (!hasFloorPlan) {
          notify('Planta baixa vazia. Desenhe ou importe uma planta no Smart Plan.');
          return;
        }
        const ok = await exportFloorPlanPdf(entries, activeProject, 'a4', companyProfile);
        notify(
          ok
            ? entries.length > 1
              ? `Planta Baixa.pdf exportada com ${entries.length} plantas.`
              : 'Planta Baixa.pdf exportada.'
            : 'Não foi possível gerar a Planta Baixa.'
        );
      } else {
        const targetTopo = topologySvgRef.current || offscreenTopoRef.current;
        const result = await exportTechnicalReportPdf(
          activeProject,
          calc,
          targetTopo,
          companyProfile,
          entries,
          hasFloorPlan
        );
        notify(
          result.exportedFloorPlan
            ? result.floorPlanCount > 1
              ? `Relatório Técnico.pdf exportado com ${result.floorPlanCount} plantas baixas.`
              : 'Relatório Técnico.pdf exportado com a Planta Baixa incluída.'
            : 'Relatório Técnico.pdf exportado.'
        );
      }
      setPdfCenterOpen(false);
    } catch (err) {
      console.error(err);
      notify('Erro ao gerar o arquivo PDF.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportPdf = openPdfCenter;
  const handleRequestCommercialPdf = () => {
    void runExportSinglePdf('commercial');
  };

  const handleChangeCompanyProfile = (next: CompanyProfile) => {
    setCompanyProfile(next);
    saveCompanyProfile(next);
  };

  const handleQuickSavePriceItem = async (payload: {
    category: CommercialLineItem['category'];
    description: string;
    unit: string;
    unitCost: number;
    photoUrl?: string;
  }) => {
    const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
    const existing = priceCatalog.find((p) => norm(p.description) === norm(payload.description));
    const now = new Date().toISOString();
    const record: PriceCatalogItem = {
      id: existing?.id || makeId('prc'),
      ownerId: user?.uid || 'local',
      category: payload.category,
      description: payload.description.trim(),
      unit: payload.unit.trim() || 'un',
      unitCost: Math.max(0, Number(payload.unitCost) || 0),
      photoUrl: payload.photoUrl,
      createdAtIso: existing?.createdAtIso || now,
      updatedAtIso: now,
    };
    try {
      const saved = await savePriceCatalogItem(user?.uid ?? null, record, !existing);
      setPriceCatalog((prev) =>
        existing ? prev.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...prev]
      );
      notify(existing ? 'Item atualizado no Catálogo de Preços Base.' : 'Item salvo no Catálogo de Preços Base.');
    } catch (err) {
      console.error(err);
      notify('Salvo localmente, mas falhou ao sincronizar na nuvem.');
    }
  };

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label || 'Visão Geral';
  const criticalCount = calc.diagnostics.filter((d) => d.severity === 'critical').length;

  return (
    <div className="min-h-screen flex bg-[#F4F6FA] text-[#0F172A]">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen ? (
        <div
          className="fixed inset-0 bg-black/40 z-30 lg:hidden no-print"
          onClick={() => setMobileMenuOpen(false)}
        />
      ) : null}

      {/* Corporate Navy Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 bg-[#0B1B34] text-white flex flex-col shrink-0 transition-transform duration-200 no-print ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between">
          <div>
            <div className="font-display text-base font-extrabold tracking-tight text-white leading-tight">
              NDS SMART DESIGN
            </div>
            <div className="text-[11px] text-sky-300 mt-0.5">NDS CFTV Digital</div>
          </div>
          <button
            className="lg:hidden text-slate-300 hover:text-white cursor-pointer"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Fechar menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-md text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#13294B] text-white'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#38BDF8]' : 'text-slate-400'}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'diagnostics' && criticalCount > 0 ? (
                  <span className="font-mono text-[11px] font-bold text-red-300 shrink-0">
                    {criticalCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-4 border-t border-white/10 space-y-2.5">
          {user ? (
            <div className="space-y-2">
              <div className="text-xs text-slate-300 truncate" title={user.email || ''}>
                {user.displayName || user.email}
              </div>
              <div className="text-[11px] text-sky-300">Nuvem Firebase ativa</div>
              <button
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <div className="text-[11px] text-slate-400 leading-snug">
                Salvando neste navegador. Entre com Google para sincronizar na nuvem.
              </div>
              <button
                onClick={handleLoginGoogle}
                className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-[#0284C7] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0369A1] cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                Entrar com Google
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract (breadcrumb + primary actions) */}
        <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 lg:px-6 h-14 flex items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              className="lg:hidden p-1.5 rounded-md text-slate-700 hover:bg-slate-100 cursor-pointer"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Abrir menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-500 hidden sm:inline truncate max-w-[200px]">
                {activeProject.projectTitle}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-display font-bold text-[#0B1B34] whitespace-nowrap shrink-0">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => persistCurrentProject(activeProject, false)}
              disabled={saving}
              className={btnSecondaryCls}
              title={
                lastSavedAt
                  ? `Salva todo o projeto (câmeras, cabeamento, switches, NVR, planta e comercial). Último salvamento: ${lastSavedAt}`
                  : 'Salva todo o projeto (câmeras, cabeamento, switches, NVR, planta e comercial).'
              }
            >
              <Save className="w-4 h-4" />
              <span className="hidden sm:inline">
                {saving ? 'Salvando…' : dirty ? 'Salvar Projeto' : lastSavedAt ? `Salvo ${lastSavedAt}` : 'Salvo'}
              </span>
            </button>
            <button
              onClick={() => window.print()}
              className={`${btnSecondaryCls} hidden md:inline-flex`}
              title="Imprimir tela"
            >
              <Printer className="w-4 h-4" />
              Imprimir
            </button>
            <button
              onClick={handleExportPdf}
              disabled={exportingPdf}
              className={btnPrimaryCls}
            >
              <FileDown className="w-4 h-4" />
              <span className="hidden sm:inline">{exportingPdf ? 'Gerando…' : 'Exportar PDF'}</span>
            </button>
          </div>
        </header>

        {toast ? (
          <div className="fixed bottom-5 right-5 z-50 bg-[#0B1B34] text-white text-xs font-medium px-4 py-2.5 rounded-md shadow-lg border border-white/10 no-print">
            {toast}
          </div>
        ) : null}

        <main className="flex-1 p-4 lg:p-6 max-w-[1440px] w-full mx-auto">
          {loadingData ? (
            <div className="space-y-4">
              <div className="h-10 bg-slate-200/70 rounded animate-pulse w-1/3" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-24 bg-slate-200/60 rounded-lg animate-pulse" />
                ))}
              </div>
              <div className="h-64 bg-slate-200/50 rounded-lg animate-pulse" />
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewModule
                  project={activeProject}
                  calc={calc}
                  onNavigate={(tab) => setActiveTab(tab as TabId)}
                  onExportPdf={handleExportPdf}
                />
              )}
              {activeTab === 'project' && (
                <ProjectInfoModule
                  project={activeProject}
                  clients={clients}
                  companyProfile={companyProfile}
                  onChangeCompanyProfile={handleChangeCompanyProfile}
                  onChange={(patch) => updateActiveProject((p) => ({ ...p, ...patch }))}
                  onSyncClient={async () => {
                    const id = await syncClientFromProject(activeProject, true);
                    if (id && id !== activeProject.clientId) {
                      updateActiveProject((p) => ({ ...p, clientId: id }));
                    }
                  }}
                  onNewProject={handleNewProject}
                  onDuplicateProject={() => handleDuplicateProject(activeProject)}
                  onExportBackup={handleExportBackup}
                  onImportBackup={handleImportBackup}
                />
              )}
              {activeTab === 'cameras' && (
                <CamerasModule
                  groups={activeProject.cameraGroups}
                  calc={calc}
                  catalogCameras={catalogCameras}
                  onChange={(next) => updateActiveProject((p) => ({ ...p, cameraGroups: next }))}
                />
              )}
              {activeTab === 'cabling' && (
                <CablingPoeModule
                  cabling={activeProject.cabling}
                  network={activeProject.network}
                  calc={calc}
                  onChangeCabling={(patch) =>
                    updateActiveProject((p) => ({ ...p, cabling: { ...p.cabling, ...patch } }))
                  }
                  onChangeNetwork={(patch) =>
                    updateActiveProject((p) => ({ ...p, network: { ...p.network, ...patch } }))
                  }
                />
              )}
              {activeTab === 'switches' && (
                <SwitchesNetworkModule
                  switches={activeProject.switches}
                  network={activeProject.network}
                  calc={calc}
                  catalogSwitches={catalogSwitches}
                  defaultRackLocation={activeProject.cabling.switchLocations}
                  onChangeSwitches={(next) => updateActiveProject((p) => ({ ...p, switches: next }))}
                  onChangeNetwork={(patch) =>
                    updateActiveProject((p) => ({ ...p, network: { ...p.network, ...patch } }))
                  }
                />
              )}
              {activeTab === 'storage' && (
                <StorageModule
                  storage={activeProject.storage}
                  calc={calc}
                  catalogNvrs={catalogNvrs}
                  onChange={(patch) =>
                    updateActiveProject((p) => ({ ...p, storage: { ...p.storage, ...patch } }))
                  }
                />
              )}
              {activeTab === 'topology' && (
                <TopologyModule
                  project={activeProject}
                  calc={calc}
                  svgRef={topologySvgRef}
                  onExportPdf={handleExportPdf}
                />
              )}
              {activeTab === 'smartplan' && (
                <SmartPlanModule
                  project={activeProject}
                  onChangeFloorPlan={(next) => updateActiveProject((p) => ({ ...p, floorPlan: next }))}
                  onSyncProjectFromPlan={handleSyncProjectFromPlan}
                  onChangeSlackPercent={(slackPercent) =>
                    updateActiveProject((p) => ({ ...p, cabling: { ...p.cabling, slackPercent } }))
                  }
                  onOpenPdfCenter={openPdfCenter}
                  onSheetBackgroundChange={(sheetId, dataUrl) => {
                    setSheetBgMap((prev) => {
                      const next = { ...prev };
                      if (dataUrl) next[sheetId] = dataUrl;
                      else delete next[sheetId];
                      return next;
                    });
                  }}
                />
              )}
              {activeTab === 'diagnostics' && (
                <DiagnosticsModule
                  calc={calc}
                  onOpenPdfCenter={openPdfCenter}
                  onExportTechnicalWithPlan={() => void runExportSinglePdf('technical')}
                />
              )}
              {activeTab === 'commercial' && (
                <CommercialModule
                  project={activeProject}
                  calc={calc}
                  companyProfile={companyProfile}
                  priceCatalog={priceCatalog}
                  onChangeCompanyProfile={handleChangeCompanyProfile}
                  onChangeProjectInfo={(patch) => updateActiveProject((p) => ({ ...p, ...patch }))}
                  onSaveToPriceCatalog={handleQuickSavePriceItem}
                  onChangeCommercial={(next) => updateActiveProject((p) => ({ ...p, commercial: next }))}
                  onSaveProposalHistory={handleSaveProposalHistory}
                  onExportProposalPdf={handleRequestCommercialPdf}
                  onOpenPdfCenter={openPdfCenter}
                />
              )}
              {activeTab === 'database' && (
                <DatabaseModule
                  projects={projects}
                  activeProjectId={activeProject.id}
                  clients={clients}
                  catalog={combinedCatalog}
                  priceCatalog={priceCatalog}
                  proposals={proposals}
                  isCloud={Boolean(user)}
                  onSelectProject={(p) => {
                    flushPendingSave();
                    setActiveProject(p);
                    setActiveTab('overview');
                    setDirty(false);
                  }}
                  onNewProject={handleNewProject}
                  onDuplicateProject={handleDuplicateProject}
                  onDeleteProject={handleDeleteProject}
                  onExportBackup={handleExportBackup}
                  onImportBackup={handleImportBackup}
                  onSaveClient={async (c) => {
                    const isNew = !clients.some((x) => x.id === c.id);
                    const saved = await saveClient(user?.uid ?? null, c, isNew);
                    setClients((prev) =>
                      isNew ? [saved, ...prev] : prev.map((x) => (x.id === saved.id ? saved : x))
                    );
                    notify('Cliente salvo.');
                  }}
                  onDeleteClient={async (id) => {
                    await removeClient(user?.uid ?? null, id);
                    setClients((prev) => prev.filter((c) => c.id !== id));
                    notify('Cliente removido.');
                  }}
                  onSaveEquipment={async (eq) => {
                    const saved = await saveEquipmentItem(user?.uid ?? null, eq, true);
                    setUserEquipment((prev) => [...prev, saved]);
                    notify('Equipamento adicionado ao catálogo.');
                  }}
                  onDeleteEquipment={async (id) => {
                    await removeEquipmentItem(user?.uid ?? null, id);
                    setUserEquipment((prev) => prev.filter((e) => e.id !== id));
                    notify('Equipamento removido.');
                  }}
                  onSavePriceItem={async (item) => {
                    const isNew = !priceCatalog.some((x) => x.id === item.id);
                    const saved = await savePriceCatalogItem(user?.uid ?? null, item, isNew);
                    setPriceCatalog((prev) =>
                      isNew ? [saved, ...prev] : prev.map((x) => (x.id === saved.id ? saved : x))
                    );
                    notify(isNew ? 'Preço base cadastrado.' : 'Preço base atualizado.');
                  }}
                  onDeletePriceItem={async (id) => {
                    await removePriceCatalogItem(user?.uid ?? null, id);
                    setPriceCatalog((prev) => prev.filter((x) => x.id !== id));
                    notify('Preço base removido.');
                  }}
                />
              )}
            </>
          )}
        </main>

        {/* Quiet Footer */}
        <footer className="border-t border-slate-200 px-6 py-3 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2 bg-white no-print">
          <span>NDS SMART DESIGN · NDS CFTV Digital</span>
          <span>Inteligência que dimensiona. Engenharia que protege.</span>
        </footer>

        <PdfExportModal
          open={pdfCenterOpen}
          projectTitle={activeProject.projectTitle}
          hasFloorPlan={hasFloorPlan}
          floorPlanReadyCount={floorPlanReadyCount}
          missingClientFields={missingPdfFields}
          exporting={exportingPdf}
          onClose={() => setPdfCenterOpen(false)}
          onOpenSmartPlan={() => setActiveTab('smartplan')}
          onOpenProjectInfo={() => setActiveTab('project')}
          onExportUnified={(sections) => void runExportUnifiedPdf(sections)}
          onExportSingle={(docType) => void runExportSinglePdf(docType)}
        />

        {/* Offscreen Topology & Floor Plan SVGs (one per sheet) so PDF export captures crisp vectors from any tab */}
        <div className="fixed -left-[9999px] top-0 pointer-events-none opacity-0" aria-hidden="true">
          <div className="w-[1120px]">
            <TopologySvgCanvas project={activeProject} calc={calc} svgRef={offscreenTopoRef} />
          </div>
          {allFloorPlanSheets.map((sheet) => (
            <div key={sheet.id} style={{ width: sheet.width }}>
              <FloorPlanExportSvg
                project={activeProject}
                sheet={sheet}
                bgDataUrl={sheetBgMap[sheet.id] || null}
                svgRef={(el) => {
                  offscreenFloorPlanRefs.current[sheet.id] = el;
                }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <WorkspaceShell />
    </AppErrorBoundary>
  );
}
