import type {
  EquipmentCatalogItem,
  FloorPlanState,
  ProjectRecord,
} from '../types/project';

export function makeId(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createEmptyFloorPlan(): FloorPlanState {
  return {
    width: 1200,
    height: 760,
    scaleMetersPerPx: 0.04, // default 25 px = 1 m (user can calibrate in 2 clicks)
    gridSizePx: 25,
    snapToGrid: true,
    iconScale: 0.62,
    fovMode: 'selected',
    legendVisible: true,
    legendPosition: 'bottom-left',
    walls: [],
    nodes: [],
    cables: [],
    texts: [],
    layers: {
      background: true,
      walls: true,
      cameras: true,
      fov: true,
      cables: true,
      infra: true,
      grid: true,
      labels: true,
    },
  };
}

export function createNewProject(ownerId = 'local'): ProjectRecord {
  const now = new Date().toISOString();
  const today = now.slice(0, 10);
  return {
    id: makeId('prj'),
    ownerId,
    clientId: '',
    clientName: '',
    companyName: '',
    address: '',
    technicalLead: '',
    projectDate: today,
    projectTitle: 'Novo Projeto CFTV IP',
    installationType: 'Comercial',
    status: 'Rascunho',
    objective:
      'Implantação de sistema de CFTV IP e rede estruturada dimensionada conforme normas técnicas aplicáveis, garantindo disponibilidade, segurança da informação e capacidade de retenção.',
    cameraGroups: [
      {
        id: makeId('grp'),
        name: 'Câmeras Externas Perímetro',
        quantity: 8,
        brand: '',
        model: '',
        resolution: '4 MP',
        fps: 20,
        codec: 'H.265',
        bitrateMbps: 4,
        powerWatts: 12,
        cameraType: 'Bullet',
        powerMethod: 'PoE',
        fovAngleDeg: 85,
        fovRangeM: 5,
      },
      {
        id: makeId('grp'),
        name: 'Câmeras Internas Circulação',
        quantity: 8,
        brand: '',
        model: '',
        resolution: '4 MP',
        fps: 20,
        codec: 'H.265',
        bitrateMbps: 3,
        powerWatts: 9.5,
        cameraType: 'Dome',
        powerMethod: 'PoE',
        fovAngleDeg: 95,
        fovRangeM: 5,
      },
    ],
    cabling: {
      extraNetworkPoints: 2,
      averageDistanceM: 42,
      customDistancesM: [],
      category: 'Cat6',
      environment: 'Interna',
      shielding: 'UTP',
      racksCount: 1,
      switchLocations: 'Rack Principal — Sala Técnica',
      fiberBackboneNeeded: false,
      slackPercent: 15,
      terminationAllowanceM: 2,
      verticalDropM: 3,
      useSmartPlanDistances: true,
    },
    switches: [
      {
        id: makeId('sw'),
        name: 'SW-POE-01',
        brand: 'Referência Genérica',
        model: '24P Gigabit PoE+ 370W (Revisar)',
        location: 'Rack Principal — Sala Técnica',
        totalPorts: 24,
        gigabitPorts: 24,
        ports2_5G: 0,
        sfpPorts: 2,
        sfpPlusPorts: 2,
        switchingCapacityGbps: 88,
        poeBudgetW: 370,
        maxWattsPerPort: 30,
        managed: true,
        vlanSupport: true,
        qosSupport: true,
        assignedCameraCount: 16,
      },
    ],
    network: {
      growthMarginPercent: 20,
      poeMarginPercent: 20,
      cableLossPercent: 15,
      trafficOverheadPercent: 15,
      monitoringStations: 1,
      streamsPerStation: 8,
      vlanSegmented: true,
      firewallPresent: true,
      uplinkSpeedMbps: 1000,
    },
    storage: {
      retentionDays: 30,
      recordingMode: 'Contínua',
      motionDutyCyclePercent: 40,
      nvrCount: 1,
      nvrChannels: 32,
      nvrIncomingMbps: 320,
      nvrBays: 4,
      diskCapacityTB: 8,
      raidLevel: 'Sem RAID',
      storageMarginPercent: 5,
      filesystemOverheadPercent: 8,
      storageMode: 'auto',
    },
    floorPlan: createEmptyFloorPlan(),
    commercial: {
      selectedPlan: 'executivo',
      applyMaterialMargin: true,
      marginPercent: 0,
      discountPercent: 0,
      validityDays: 7,
      validityText: '07 dias corridos',
      proposalRef: `#NDS-${String(Math.floor(100 + Math.random() * 899)).padStart(4, '0')}`,
      issueDate: now.slice(0, 10),
      executionDeadline: 'A combinar após aprovação',
      warrantyText: '12 meses para equipamentos',
      paymentTerms: 'PIX, transferência bancária, cartão ou 50% na aprovação e 50% na entrega.',
      notes: 'Valores de equipamentos devem ser confirmados no momento do fechamento.',
      items: [],
      installationCost: 0,
      laborCost: 0,
      laborDuration: '2 dias',
      laborDescription: 'Instalação física, passagem e certificação de cabeamento, configuração de rede/VLAN/NVR, ajustes de foco/FOV e testes finais.',
    },
    createdAtIso: now,
    updatedAtIso: now,
  };
}

export function createSampleProject(ownerId = 'local'): ProjectRecord {
  const base = createNewProject(ownerId);
  const swId = 'sw-sample-1';
  const grpExt = 'grp-sample-ext';
  const grpInt = 'grp-sample-int';
  const grpPtz = 'grp-sample-ptz';

  base.projectTitle = 'Edifício Corporativo — Exemplo Técnico';
  base.clientName = 'Carlos Mendes';
  base.companyName = 'Horizonte Logística Ltda';
  base.address = 'Av. Industrial, 1450 — Centro Empresarial';
  base.technicalLead = 'Eng. Técnico NDS';
  base.installationType = 'Corporativo';
  base.status = 'Em Análise';
  base.cameraGroups = [
    {
      id: grpExt,
      name: 'Perímetro Externo',
      quantity: 6,
      brand: 'Referência',
      model: 'Bullet 4MP IR',
      resolution: '4 MP',
      fps: 20,
      codec: 'H.265',
      bitrateMbps: 4,
      powerWatts: 12,
      cameraType: 'Bullet',
      powerMethod: 'PoE',
      fovAngleDeg: 82,
      fovRangeM: 6,
    },
    {
      id: grpInt,
      name: 'Recepção e Corredores',
      quantity: 8,
      brand: 'Referência',
      model: 'Dome 4MP',
      resolution: '4 MP',
      fps: 20,
      codec: 'H.265',
      bitrateMbps: 3,
      powerWatts: 9,
      cameraType: 'Dome',
      powerMethod: 'PoE',
      fovAngleDeg: 95,
      fovRangeM: 5,
    },
    {
      id: grpPtz,
      name: 'Estacionamento PTZ',
      quantity: 2,
      brand: 'Referência',
      model: 'PTZ 5MP PoE+',
      resolution: '5 MP',
      fps: 30,
      codec: 'H.265',
      bitrateMbps: 6,
      powerWatts: 22,
      cameraType: 'PTZ',
      powerMethod: 'PoE+',
      fovAngleDeg: 65,
      fovRangeM: 8,
    },
  ];
  base.switches = [
    {
      id: swId,
      name: 'SW-POE-01',
      brand: 'Referência Genérica',
      model: '24P Gigabit PoE+ 370W',
      location: 'Rack Principal — Sala Técnica',
      totalPorts: 24,
      gigabitPorts: 24,
      ports2_5G: 0,
      sfpPorts: 2,
      sfpPlusPorts: 2,
      switchingCapacityGbps: 88,
      poeBudgetW: 370,
      maxWattsPerPort: 30,
      managed: true,
      vlanSupport: true,
      qosSupport: true,
      assignedCameraCount: 16,
    },
  ];

  // Clean sample architectural layout in Smart Plan so users immediately see an interactive floor plan
  base.floorPlan = {
    width: 1200,
    height: 760,
    scaleMetersPerPx: 0.04, // 25px = 1m => 48m x 30.4m canvas
    gridSizePx: 25,
    snapToGrid: true,
    walls: [
      { id: 'w-room-1', x1: 125, y1: 125, x2: 1050, y2: 625, kind: 'room', label: 'Galpão / Área Corporativa (37m × 20m)' },
      { id: 'w-1', x1: 425, y1: 125, x2: 425, y2: 425, kind: 'wall' },
      { id: 'w-2', x1: 425, y1: 425, x2: 725, y2: 425, kind: 'wall' },
      { id: 'w-3', x1: 725, y1: 125, x2: 725, y2: 350, kind: 'wall' },
      { id: 'w-room-2', x1: 750, y1: 450, x2: 1025, y2: 600, kind: 'room', label: 'Sala Técnica / Rack' },
    ],
    nodes: [
      { id: 'n-rack-1', code: 'RACK-01', type: 'rack', x: 950, y: 525, rotationDeg: 0, fovAngleDeg: 0, fovRangeM: 0, label: 'Rack Principal' },
      { id: 'n-sw-1', code: 'SW-01', type: 'switch', x: 900, y: 525, rotationDeg: 0, fovAngleDeg: 0, fovRangeM: 0, label: 'SW-POE-01 (24P)' },
      { id: 'n-nvr-1', code: 'NVR-01', type: 'nvr', x: 990, y: 525, rotationDeg: 0, fovAngleDeg: 0, fovRangeM: 0, label: 'NVR 32ch RAID 5' },
      { id: 'n-cam-1', code: 'CAM-01', type: 'camera', x: 150, y: 150, rotationDeg: 45, fovAngleDeg: 82, fovRangeM: 5, cameraGroupId: grpExt, cameraType: 'Bullet', switchId: swId, powerWatts: 12, bitrateMbps: 4, label: 'Entrada Principal' },
      { id: 'n-cam-2', code: 'CAM-02', type: 'camera', x: 150, y: 600, rotationDeg: 315, fovAngleDeg: 82, fovRangeM: 5, cameraGroupId: grpExt, cameraType: 'Bullet', switchId: swId, powerWatts: 12, bitrateMbps: 4, label: 'Acesso Lateral' },
      { id: 'n-cam-3', code: 'CAM-03', type: 'camera', x: 450, y: 150, rotationDeg: 65, fovAngleDeg: 95, fovRangeM: 5, cameraGroupId: grpInt, cameraType: 'Dome', switchId: swId, powerWatts: 9, bitrateMbps: 3, label: 'Recepção' },
      { id: 'n-cam-4', code: 'CAM-04', type: 'camera', x: 700, y: 400, rotationDeg: 220, fovAngleDeg: 95, fovRangeM: 5, cameraGroupId: grpInt, cameraType: 'Dome', switchId: swId, powerWatts: 9, bitrateMbps: 3, label: 'Corredor Central' },
      { id: 'n-cam-5', code: 'CAM-05', type: 'camera', x: 1025, y: 150, rotationDeg: 135, fovAngleDeg: 65, fovRangeM: 7, cameraGroupId: grpPtz, cameraType: 'PTZ', switchId: swId, powerWatts: 22, bitrateMbps: 6, label: 'PTZ Estacionamento' },
    ],
    cables: [
      { id: 'c-1', code: 'CAB-01', fromNodeId: 'n-cam-1', toNodeId: 'n-sw-1', points: [{ x: 150, y: 150 }, { x: 150, y: 125 }, { x: 900, y: 125 }, { x: 900, y: 525 }], color: '#0284C7', category: 'Cat6', lengthPx: 1175, estimatedLengthM: 58.1 },
      { id: 'c-2', code: 'CAB-02', fromNodeId: 'n-cam-2', toNodeId: 'n-sw-1', points: [{ x: 150, y: 600 }, { x: 900, y: 600 }, { x: 900, y: 525 }], color: '#0284C7', category: 'Cat6', lengthPx: 825, estimatedLengthM: 42.0 },
      { id: 'c-3', code: 'CAB-03', fromNodeId: 'n-cam-3', toNodeId: 'n-sw-1', points: [{ x: 450, y: 150 }, { x: 900, y: 150 }, { x: 900, y: 525 }], color: '#0284C7', category: 'Cat6', lengthPx: 825, estimatedLengthM: 42.0 },
      { id: 'c-4', code: 'CAB-04', fromNodeId: 'n-cam-4', toNodeId: 'n-sw-1', points: [{ x: 700, y: 400 }, { x: 900, y: 400 }, { x: 900, y: 525 }], color: '#0284C7', category: 'Cat6', lengthPx: 325, estimatedLengthM: 19.0 },
      { id: 'c-5', code: 'CAB-05', fromNodeId: 'n-cam-5', toNodeId: 'n-sw-1', points: [{ x: 1025, y: 150 }, { x: 900, y: 150 }, { x: 900, y: 525 }], color: '#D97706', category: 'Cat6', lengthPx: 500, estimatedLengthM: 27.0 },
    ],
    texts: [
      { id: 't-1', x: 160, y: 380, text: 'Área de Carga e Descarga' },
      { id: 't-2', x: 510, y: 260, text: 'Recepção / Administração' },
    ],
    layers: {
      background: true,
      walls: true,
      cameras: true,
      fov: true,
      cables: true,
      infra: true,
      grid: true,
      labels: true,
    },
  };

  return base;
}

export const REFERENCE_EQUIPMENT_CATALOG: Omit<EquipmentCatalogItem, 'ownerId' | 'createdAtIso' | 'updatedAtIso'>[] = [
  {
    id: 'ref-cam-bullet-4mp',
    category: 'camera',
    brand: 'Referência Técnica',
    model: 'Bullet IP 4 MP PoE',
    description: 'Perfil de referência para perímetro externo (revisar ficha do fabricante).',
    isReference: true,
    specs: { resolution: '4 MP', bitrateMbps: 4, powerWatts: 12, cameraType: 'Bullet', powerMethod: 'PoE', codec: 'H.265', fps: 20 },
  },
  {
    id: 'ref-cam-dome-4mp',
    category: 'camera',
    brand: 'Referência Técnica',
    model: 'Dome IP 4 MP PoE',
    description: 'Perfil de referência para ambientes internos e circulação.',
    isReference: true,
    specs: { resolution: '4 MP', bitrateMbps: 3, powerWatts: 9.5, cameraType: 'Dome', powerMethod: 'PoE', codec: 'H.265', fps: 20 },
  },
  {
    id: 'ref-cam-ptz-5mp',
    category: 'camera',
    brand: 'Referência Técnica',
    model: 'PTZ IP 5 MP PoE+',
    description: 'Perfil de referência para grandes áreas abertas (802.3at).',
    isReference: true,
    specs: { resolution: '5 MP', bitrateMbps: 6, powerWatts: 22, cameraType: 'PTZ', powerMethod: 'PoE+', codec: 'H.265', fps: 30 },
  },
  {
    id: 'ref-sw-8p-120w',
    category: 'switch',
    brand: 'Referência Técnica',
    model: '8P Gigabit PoE+ 120W (2 SFP)',
    description: 'Switch gerenciável de acesso compacto.',
    isReference: true,
    specs: { totalPorts: 10, gigabitPorts: 8, ports2_5G: 0, sfpPorts: 2, sfpPlusPorts: 0, switchingCapacityGbps: 20, poeBudgetW: 120, maxWattsPerPort: 30, managed: true, vlanSupport: true, qosSupport: true },
  },
  {
    id: 'ref-sw-24p-370w',
    category: 'switch',
    brand: 'Referência Técnica',
    model: '24P Gigabit PoE+ 370W (4 SFP+)',
    description: 'Switch gerenciável de distribuição CFTV com uplinks 10G.',
    isReference: true,
    specs: { totalPorts: 24, gigabitPorts: 24, ports2_5G: 0, sfpPorts: 0, sfpPlusPorts: 4, switchingCapacityGbps: 128, poeBudgetW: 370, maxWattsPerPort: 30, managed: true, vlanSupport: true, qosSupport: true },
  },
  {
    id: 'ref-sw-48p-740w',
    category: 'switch',
    brand: 'Referência Técnica',
    model: '48P Gigabit PoE+ 740W (4 SFP+)',
    description: 'Switch corporativo de alta densidade PoE+.',
    isReference: true,
    specs: { totalPorts: 48, gigabitPorts: 48, ports2_5G: 0, sfpPorts: 0, sfpPlusPorts: 4, switchingCapacityGbps: 176, poeBudgetW: 740, maxWattsPerPort: 30, managed: true, vlanSupport: true, qosSupport: true },
  },
  {
    id: 'ref-nvr-16ch',
    category: 'nvr',
    brand: 'Referência Técnica',
    model: 'NVR 16 Canais / 2 Baias / 160 Mbps',
    description: 'Gravador para projetos comerciais de pequeno/médio porte.',
    isReference: true,
    specs: { nvrChannels: 16, nvrBays: 2, nvrIncomingMbps: 160 },
  },
  {
    id: 'ref-nvr-32ch',
    category: 'nvr',
    brand: 'Referência Técnica',
    model: 'NVR 32 Canais / 4 Baias / 320 Mbps',
    description: 'Gravador corporativo com suporte a RAID.',
    isReference: true,
    specs: { nvrChannels: 32, nvrBays: 4, nvrIncomingMbps: 320 },
  },
  {
    id: 'ref-nvr-64ch',
    category: 'nvr',
    brand: 'Referência Técnica',
    model: 'NVR 64 Canais / 8 Baias / 512 Mbps',
    description: 'Gravador industrial/condomínio de alta capacidade.',
    isReference: true,
    specs: { nvrChannels: 64, nvrBays: 8, nvrIncomingMbps: 512 },
  },
];

export const CABLE_COLORS = [
  { label: 'Azul Tech (Cat6 Padrão)', value: '#0284C7' },
  { label: 'Marinho (Backbone)', value: '#0B1B34' },
  { label: 'Verde (VLAN CFTV)', value: '#059669' },
  { label: 'Âmbar (PoE+ / PTZ)', value: '#D97706' },
  { label: 'Vermelho (Fibra Óptica)', value: '#DC2626' },
  { label: 'Roxo (Dados/Extra)', value: '#7C3AED' },
];
