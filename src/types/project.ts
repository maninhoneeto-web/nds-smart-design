export type InstallationType =
  | 'Residencial'
  | 'Comercial'
  | 'Industrial'
  | 'Condomínio'
  | 'Corporativo'
  | 'Hospitalar'
  | 'Educacional';

export type CameraResolution = '2 MP' | '4 MP' | '5 MP' | '8 MP' | 'Personalizada';
export type VideoCodec = 'H.264' | 'H.265' | 'H.265+' | 'Outro';
export type CameraType = 'Bullet' | 'Dome' | 'PTZ' | 'LPR' | 'Turret' | 'Panorâmica';
export type PowerMethod = 'PoE' | 'PoE+' | 'Fonte Individual';
export type PoEStandard = 'IEEE 802.3af' | 'IEEE 802.3at' | 'IEEE 802.3bt (Tipo 3)' | 'IEEE 802.3bt (Tipo 4)';

export type CableCategory = 'Cat5e' | 'Cat6' | 'Cat6A';
export type CableEnvironment = 'Interna' | 'Externa';
export type CableShielding = 'UTP' | 'Blindado (FTP/STP)';

export type RecordingMode = 'Contínua' | 'Movimento';
export type RaidLevel = 'Sem RAID' | 'RAID 0' | 'RAID 1' | 'RAID 5' | 'RAID 6' | 'RAID 10';

export type PlanTier = 'diagnostico' | 'executivo' | 'implantacao';
export type ProjectStatus = 'Rascunho' | 'Em Análise' | 'Aprovado' | 'Proposta Enviada';

export interface CameraGroup {
  id: string;
  name: string;
  quantity: number;
  brand: string;
  model: string;
  resolution: CameraResolution;
  customResolution?: string;
  fps: number;
  codec: VideoCodec;
  bitrateMbps: number;
  powerWatts: number;
  cameraType: CameraType;
  powerMethod: PowerMethod;
  fovAngleDeg: number;
  fovRangeM: number;
}

export interface CablingConfig {
  extraNetworkPoints: number;
  averageDistanceM: number;
  customDistancesM: number[];
  category: CableCategory;
  environment: CableEnvironment;
  shielding: CableShielding;
  racksCount: number;
  switchLocations: string;
  fiberBackboneNeeded: boolean;
  slackPercent: number;
  terminationAllowanceM: number;
  verticalDropM: number;
  useSmartPlanDistances: boolean;
  cablingMode?: 'auto' | 'manual';
  manualBoxes305m?: number;
  manualTotalMeters?: number;
  manualTotalPoints?: number;
}

export interface SwitchSpec {
  id: string;
  name: string;
  brand: string;
  model: string;
  location: string;
  quantity?: number;
  totalPorts: number;
  gigabitPorts: number;
  ports2_5G: number;
  sfpPorts: number;
  sfpPlusPorts: number;
  switchingCapacityGbps: number;
  poeBudgetW: number;
  maxWattsPerPort: number;
  managed: boolean;
  vlanSupport: boolean;
  qosSupport: boolean;
  assignedCameraCount: number;
  assignedPoELoadOverrideW?: number;
}

export interface NetworkConfig {
  growthMarginPercent: number;
  poeMarginPercent: number;
  cableLossPercent: number;
  trafficOverheadPercent: number;
  monitoringStations: number;
  streamsPerStation: number;
  vlanSegmented: boolean;
  firewallPresent: boolean;
  uplinkSpeedMbps: number; // 1000 | 2500 | 10000
}

export interface StorageConfig {
  retentionDays: number;
  recordingMode: RecordingMode;
  motionDutyCyclePercent: number;
  nvrCount: number;
  nvrChannels: number;
  nvrIncomingMbps: number;
  nvrBays: number;
  diskCapacityTB: number;
  raidLevel: RaidLevel;
  storageMarginPercent: number;
  filesystemOverheadPercent: number;
  storageMode?: 'auto' | 'manual';
  manualDiskCount?: number;
}

export type FloorRoomType =
  | 'comum'
  | 'tecnica'
  | 'escritorio'
  | 'externa'
  | 'estacionamento'
  | 'circulacao'
  | 'deposito';

export type FloorTextureType =
  | 'madeira'
  | 'porcelanato'
  | 'carpete'
  | 'concreto'
  | 'asfalto'
  | 'grama';

export type FloorRenderStyle = 'technical' | 'humanized';

export type FloorSymbolKind =
  | 'door'
  | 'door_double'
  | 'window'
  | 'gate'
  | 'stairs'
  | 'desk_chair'
  | 'meeting_table'
  | 'sofa'
  | 'counter'
  | 'toilet'
  | 'sink'
  | 'car'
  | 'shelf'
  | 'tree'
  | 'rack_2d';

export interface FloorProp {
  id: string;
  kind: FloorSymbolKind;
  x: number;
  y: number;
  widthM: number;
  heightM: number;
  rotationDeg: number;
  flipX?: boolean;
  label?: string;
}

export interface FloorWall {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  kind: 'wall' | 'room';
  label?: string;
  color?: string;
  roomType?: FloorRoomType;
  floorTexture?: FloorTextureType;
}

export type FloorNodeType = 'camera' | 'switch' | 'rack' | 'nvr' | 'point' | 'electrical';
export type FloorMarkerStyle = 'icon' | 'photo';
export type FloorPhotoShape = 'circle' | 'square';
export type FloorFovMode = 'hidden' | 'selected' | 'all';
export type FloorLegendPosition = 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right';

export interface FloorNode {
  id: string;
  code: string; // CAM-01, SW-01, RACK-01, NVR-01, PT-01, EL-01
  type: FloorNodeType;
  x: number;
  y: number;
  rotationDeg: number;
  fovAngleDeg: number;
  fovRangeM: number;
  cameraGroupId?: string;
  cameraType?: CameraType;
  label: string;
  switchId?: string;
  powerWatts?: number;
  bitrateMbps?: number;
  notes?: string;
  markerStyle?: FloorMarkerStyle;
  photoUrl?: string;
  photoShape?: FloorPhotoShape;
  iconColor?: string;
  flipX?: boolean; // horizontal mirror (left <-> right) without flipping upside down
}

export interface FloorCable {
  id: string;
  code: string; // CAB-01
  fromNodeId: string;
  toNodeId: string;
  points: { x: number; y: number }[];
  color: string;
  category: CableCategory | 'Fibra Óptica';
  lengthPx: number;
  estimatedLengthM: number;
}

export interface FloorTextNote {
  id: string;
  x: number;
  y: number;
  text: string;
  rotationDeg?: number;
  fontSize?: number;
  color?: string;
}

export interface FloorPlanLayers {
  background: boolean;
  walls: boolean;
  cameras: boolean;
  fov: boolean;
  cables: boolean;
  infra: boolean;
  grid: boolean;
  labels: boolean;
  props?: boolean;
  dimensions?: boolean;
}

export interface FloorPlanSheet {
  id: string;
  name: string;
  width: number;
  height: number;
  scaleMetersPerPx: number | null;
  gridSizePx: number;
  snapToGrid: boolean;
  orthoLock?: boolean;
  iconScale?: number;
  fovMode?: FloorFovMode;
  legendVisible?: boolean;
  legendPosition?: FloorLegendPosition;
  renderStyle?: FloorRenderStyle;
  wallThicknessPx?: number;
  showDimensions?: boolean;
  backgroundFileName?: string;
  walls: FloorWall[];
  nodes: FloorNode[];
  cables: FloorCable[];
  texts: FloorTextNote[];
  props?: FloorProp[];
  layers: FloorPlanLayers;
}

export interface FloorPlanState {
  width: number;
  height: number;
  scaleMetersPerPx: number | null; // null = not yet calibrated
  gridSizePx: number;
  snapToGrid: boolean;
  orthoLock?: boolean;
  iconScale?: number; // 0.5 to 1.5, default 0.62 (~40% smaller for clean plans)
  fovMode?: FloorFovMode; // 'hidden' | 'selected' | 'all', default 'selected'
  legendVisible?: boolean; // default true
  legendPosition?: FloorLegendPosition; // default 'bottom-left'
  renderStyle?: FloorRenderStyle; // 'technical' | 'humanized'
  wallThicknessPx?: number; // configurable wall thickness (3-12px)
  showDimensions?: boolean; // architectural room dimensions in meters
  backgroundFileName?: string;
  walls: FloorWall[];
  nodes: FloorNode[];
  cables: FloorCable[];
  texts: FloorTextNote[];
  props?: FloorProp[]; // 2D architectural doors, windows & furniture
  layers: FloorPlanLayers;
  sheets?: FloorPlanSheet[]; // unlimited multi-floor-plan tabs (mirrors active sheet onto top-level fields)
  activeSheetId?: string;
}

export interface CompanyProfile {
  logoUrl: string;
  legalName: string;
  brandSubtitle?: string;
  tradeName?: string;
  email?: string;
  cnpj: string;
  address: string;
  phone: string;
  website: string;
  technicalLead: string;
  tagline?: string;
  footerPhrase: string;
}

export interface CommercialLineItem {
  id: string;
  category: 'Equipamento' | 'Cabeamento' | 'Infraestrutura' | 'Instalação' | 'Mão de Obra';
  description: string;
  unit: string;
  quantity: number;
  unitPrice: number; // Always Custo Unitário (R$) manually entered or pulled from user's Price Catalog; never invented!
  photoUrl?: string;
}

export interface CommercialFinancingConfig {
  enabled?: boolean;
  pixDiscountPercent?: number;
  downPaymentValue?: number;
  installments?: number;
  monthlyInterestPercent?: number;
}

export interface CommercialAcceptance {
  acceptedAtIso: string;
  signerName: string;
  signerDocument?: string;
  signatureDataUrl?: string;
  mode: 'signature' | 'text';
}

export interface CommercialConfig {
  selectedPlan: PlanTier;
  applyMaterialMargin?: boolean;
  marginPercent: number;
  discountPercent: number;
  validityDays: number;
  validityText?: string;
  proposalRef?: string;
  issueDate?: string; // ISO YYYY-MM-DD
  executionDeadline?: string;
  warrantyText?: string;
  paymentTerms: string;
  notes: string;
  items: CommercialLineItem[];
  installationCost: number;
  laborCost: number;
  laborDuration?: string;
  laborDescription?: string;
  clientWhatsApp?: string;
  showPlanComparison?: boolean;
  financing?: CommercialFinancingConfig;
  acceptance?: CommercialAcceptance;
}

export interface PriceCatalogItem {
  id: string;
  ownerId: string;
  category: CommercialLineItem['category'];
  description: string;
  unit: string;
  unitCost: number;
  photoUrl?: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ProjectRecord {
  id: string;
  ownerId: string;
  clientId: string;
  clientName: string;
  companyName: string;
  address: string;
  technicalLead: string;
  projectDate: string;
  projectTitle: string;
  installationType: InstallationType;
  status: ProjectStatus;
  objective: string;
  cameraGroups: CameraGroup[];
  cabling: CablingConfig;
  switches: SwitchSpec[];
  network: NetworkConfig;
  storage: StorageConfig;
  floorPlan: FloorPlanState;
  commercial: CommercialConfig;
  createdAt?: unknown;
  updatedAt?: unknown;
  updatedAtIso: string;
  createdAtIso: string;
}

export interface ClientRecord {
  id: string;
  ownerId: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface EquipmentCatalogItem {
  id: string;
  ownerId: string;
  category: 'camera' | 'switch' | 'nvr';
  brand: string;
  model: string;
  description: string;
  isReference: boolean;
  specs: Record<string, string | number | boolean>;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface ProposalRecord {
  id: string;
  ownerId: string;
  projectId: string;
  clientName: string;
  projectTitle: string;
  planTier: PlanTier;
  equipmentSubtotal: number;
  servicesSubtotal: number;
  totalCost: number;
  marginPercent: number;
  discountPercent: number;
  finalPrice: number;
  notes: string;
  createdAtIso: string;
}

export type DiagnosticSeverity = 'critical' | 'warning' | 'info' | 'ok';

export interface DiagnosticFinding {
  id: string;
  severity: DiagnosticSeverity;
  category: 'Cabeamento' | 'PoE' | 'Switches' | 'Rede' | 'Armazenamento' | 'Arquitetura';
  title: string;
  consequence: string;
  recommendation: string;
  fixSuggestion: string;
  metric?: string;
}

export interface AuditFormula {
  module: string;
  label: string;
  formula: string;
  result: string;
  assumption: string;
}

export interface MaterialItem {
  id: string;
  category: 'Equipamento' | 'Cabeamento' | 'Infraestrutura';
  description: string;
  unit: string;
  quantity: number;
  specNote: string;
}
