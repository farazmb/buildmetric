export const brand = 'BuildMetric';
export const tagline = 'Precision for every project.';

export const sitePages = {
  about: { path: '/about/', label: 'About us' },
  privacy: { path: '/privacy-policy/', label: 'Privacy policy' },
  contact: { path: '/contact/', label: 'Contact' },
  terms: { path: '/terms/', label: 'Terms of use' },
  methodology: { path: '/methodology/', label: 'Calculation methodology' },
} as const;

export type SitePageId = keyof typeof sitePages;

export const categorySections = {
  'Landscaping': 'landscaping',
  'Paving & masonry': 'paving-and-masonry',
  'Decking, fencing & roofing': 'decking-fencing-and-roofing',
  'Walls & ceilings': 'walls-and-ceilings',
  'Flooring & tiling': 'flooring-and-tiling',
  'Logistics': 'logistics',
  'Woodworking': 'woodworking',
} as const;

export const calculators = {
  gravel: {
    label: 'Gravel calculator', category: 'Landscaping', path: '/',
    summary: 'Convert driveway or path measurements into cubic yards and tons, then compare delivered quotes.',
  },
  mulch: {
    label: 'Mulch calculator', category: 'Landscaping', path: '/calculators/landscaping/mulch-calculator/',
    summary: 'Estimate bags or cubic yards for beds and tree rings, including material already in place.',
  },
  sod: {
    label: 'Sod calculator', category: 'Landscaping', path: '/calculators/landscaping/sod-calculator/',
    summary: 'Subtract areas you won’t cover and compare pallets, rolls, slabs, or mixed orders.',
  },
  topsoil: {
    label: 'Topsoil calculator', category: 'Landscaping', path: '/calculators/landscaping/topsoil-calculator/',
    summary: 'Find the bags or loose cubic yards for beds and lawns, with an optional settling allowance.',
  },
  asphalt: {
    label: 'Asphalt calculator', category: 'Paving & masonry', path: '/calculators/paving/asphalt-calculator/',
    summary: 'Convert compacted thickness and density to tons and group truckloads by mix and delivery day.',
  },
  brick: {
    label: 'Brick and mortar calculator', category: 'Paving & masonry', path: '/calculators/masonry/brick-calculator/',
    summary: 'Subtract openings and estimate bricks, full packs, and mortar bags for walls and gables.',
  },
  concrete: {
    label: 'Concrete calculator', category: 'Paving & masonry', path: '/calculators/concrete/concrete-calculator/',
    summary: 'Size slab, footing, and round pours, then compare bagged and ready-mix quantities.',
  },
  paver: {
    label: 'Paver calculator', category: 'Paving & masonry', path: '/calculators/paving/paver-calculator/',
    summary: 'Estimate pavers, compacted base, and bedding sand for a patio or walkway.',
  },
  retainingWall: {
    label: 'Retaining wall block calculator', category: 'Paving & masonry', path: '/calculators/masonry/retaining-wall-block-calculator/',
    summary: 'Count blocks by section and course, then round wall blocks and caps to purchase quantities.',
  },
  deck: {
    label: 'Deck board calculator', category: 'Decking, fencing & roofing', path: '/calculators/decking/deck-board-calculator/',
    summary: 'Compare board direction, stock length, edge cuts, and the quantity to buy.',
  },
  fence: {
    label: 'Fence calculator', category: 'Decking, fencing & roofing', path: '/calculators/fencing/fence-calculator/',
    summary: 'Lay out a fence run with gate openings and count posts and sections.',
  },
  roofing: {
    label: 'Roofing calculator', category: 'Decking, fencing & roofing', path: '/calculators/roofing/roofing-calculator/',
    summary: 'Convert roof pitch and plane measurements to roofing squares and shingle bundles.',
  },
  drywall: {
    label: 'Drywall calculator', category: 'Walls & ceilings', path: '/calculators/drywall/drywall-calculator/',
    summary: 'Find sheet counts for walls and ceilings, then estimate materials and labor from your rates.',
  },
  insulation: {
    label: 'Insulation calculator', category: 'Walls & ceilings', path: '/calculators/insulation/insulation-calculator/',
    summary: 'Use package or chart coverage to estimate batt packages and blown-in bags.',
  },
  paint: {
    label: 'Paint calculator', category: 'Walls & ceilings', path: '/calculators/painting/paint-calculator/',
    summary: 'Estimate wall and ceiling paint by coat count, label coverage, and available can sizes.',
  },
  wallpaper: {
    label: 'Wallpaper calculator', category: 'Walls & ceilings', path: '/calculators/wallpaper/wallpaper-calculator/',
    summary: 'Estimate rolls and plan full-height cuts around a straight or half-drop repeat.',
  },
  flooring: {
    label: 'Flooring calculator', category: 'Flooring & tiling', path: '/calculators/flooring/flooring-calculator/',
    summary: 'Compare buying flooring cartons by room or as one combined order.',
  },
  grout: {
    label: 'Tile grout calculator', category: 'Flooring & tiling', path: '/calculators/tiling/grout-calculator/',
    summary: 'Estimate packages from a grout coverage chart or calculate joint volume from tile dimensions.',
  },
  tile: {
    label: 'Tile calculator', category: 'Flooring & tiling', path: '/calculators/tiling/tile-calculator/',
    summary: 'Estimate tile boxes and grout, and check the edge cuts for a centered straight grid.',
  },
  freight: {
    label: 'Freight density calculator', category: 'Logistics', path: '/calculators/logistics/freight-density-calculator/',
    summary: 'Calculate shipment volume and density for one handling unit or a mixed load.',
  },
  plywood: {
    label: 'Plywood cut list optimizer', category: 'Woodworking', path: '/calculators/woodworking/plywood-cut-list-optimizer/',
    summary: 'Lay out parts on sheets with allowances for saw kerf, edge trim, and grain direction.',
  },
} as const satisfies Record<string, {
  label: string;
  category: keyof typeof categorySections;
  path: string;
  summary: string;
}>;

export type CalculatorId = keyof typeof calculators;

export function sitePath(path: string) {
  return import.meta.env.BASE_URL.replace(/\/$/, '') + path;
}

export function calculatorHref(id: CalculatorId) {
  return sitePath(calculators[id].path);
}

export const directoryHref = sitePath('/calculators/');

export const calculatorGroups = Map.groupBy(
  (Object.keys(calculators) as CalculatorId[]).map((id) => ({
    id,
    ...calculators[id],
    href: calculatorHref(id),
  })),
  (calculator) => calculator.category,
);
