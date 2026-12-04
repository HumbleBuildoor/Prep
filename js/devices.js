// Devices a household might run from stored power in a cut, with a typical figure to start from. Every figure here is an
// estimate to be corrected: the watts on the device's own label, or the watts a power station shows while the device runs,
// are better. Where each typical figure comes from is under SOURCES in defaults.js.
//
// keep is the furthest the household would cut back and still run the device: 'bare' runs whatever happens, 'basic' is switched
// off at Bare minimum, 'comfort' runs only when Comfortable. cycles marks a motor that switches on and off: the share of its
// rated watts it draws is worked out from the household's climate (dutyOf in calc.js). dc marks a device that can run on USB or
// DC with a lead, so the app can say what moving it off the mains socket would save. usb marks a kind that runs on USB or DC from the start.

export const KEEPS = [['bare', 'Bare minimum'], ['basic', 'Normal'], ['comfort', 'Comfortable']];

export const KINDS = [
  { id: 'fan', name: 'Stand fan', w: 58, h: 8, keep: 'basic', note: 'A typical rating, from one appliance study. The label on yours is better.',
    icon: '<circle cx="12" cy="9.5" r="6.5"/><path d="M12 9.5V5.2M12 9.5l3.7 2.1M12 9.5l-3.7 2.1"/><path d="M12 16v4M8.5 20h7"/>' },
  { id: 'ceilfan', name: 'Ceiling fan', w: 73, h: 8, keep: 'basic', note: 'A typical rating, from one appliance study. The label on yours is better.',
    icon: '<path d="M12 3v5"/><circle cx="12" cy="10" r="2"/><path d="M10 10c-2.5-1.5-5-1.5-7 0 2 1.5 4.5 1.5 7 0zM14 10c2.5-1.5 5-1.5 7 0-2 1.5-4.5 1.5-7 0zM12 12c-1.5 2.5-1.5 5 0 7 1.5-2 1.5-4.5 0-7z"/>' },
  { id: 'usbfan', name: 'Battery or USB fan', w: 5, h: 8, keep: 'basic', usb: true, note: 'The labels of small USB fans give 1.5 to 5 W. The app starts from 5 W, the high end.',
    icon: '<circle cx="12" cy="11" r="7"/><path d="M12 11c0-3 2-4 3-3s0 3-3 3zM12 11c-3 0-4-2-3-3s3 0 3 3zM12 11c0 3-2 4-3 3s0-3 3-3z"/><path d="M12 18v3M9 21h6"/>' },
  { id: 'router', name: 'Wi-Fi router', w: 12, h: 24, keep: 'basic', dc: true, note: 'Routers draw 5 to 20 W. The internet line itself must still be working.',
    icon: '<rect x="3.5" y="13.5" width="17" height="6" rx="2"/><path d="M7.5 16.5h.01M11 16.5h.01M8.5 9.8a5 5 0 0 1 7 0M6 7.2a8.5 8.5 0 0 1 12 0"/>' },
  { id: 'fridge', name: 'Fridge', w: 150, h: 24, cycles: true, keep: 'comfort', kwh: true, note: 'A fridge’s motor switches on and off, so over a day it draws only part of its rated watts. How much is worked out from your climate. The kWh a year on its energy label is a better figure.',
    icon: '<rect x="6" y="3" width="12" height="18" rx="2"/><path d="M6 10h12M9 6v2M9 13v3"/>' },
  { id: 'cpap', name: 'CPAP machine', w: 53, h: 8, keep: 'bare', dc: true, note: 'Typical for one common model. It uses less with the humidifier off.',
    icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>' },
  { id: 'medical', name: 'Medical device', w: null, h: null, keep: 'bare', note: 'Read the watts on its label or power supply.',
    icon: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>' },
  { id: 'laptop', name: 'Laptop', w: 50, h: 4, keep: 'comfort', dc: true, note: 'A typical laptop while in use.',
    icon: '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M3 18.5h18"/>' },
  { id: 'tv', name: 'TV', w: 50, h: 4, keep: 'comfort', note: 'A 36-inch set draws 40 to 60 W. Bigger ones draw more.',
    icon: '<rect x="3.5" y="5" width="17" height="11" rx="1.5"/><path d="M8.5 20h7"/>' },
  { id: 'aircon', name: 'Air-con', w: 746, h: 8, cycles: true, keep: 'comfort', note: 'A 1 hp unit. Its compressor eases off once the room is cool, so it draws only part of its rated watts. How much is worked out from your climate. Few power stations can carry it for long.',
    icon: '<rect x="3" y="5" width="18" height="8" rx="2"/><path d="M7 10h10M8 16v2M12 16v3M16 16v2"/>' },
  { id: 'cooker', name: 'Cooking appliance', w: null, h: null, keep: 'comfort', note: 'A kettle, a rice cooker, an induction hob. Read the watts on its label: most draw more than a small power station can give.',
    icon: '<path d="M5 11h14v5a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM3 11h18M9 4.500c-1 1.500 1 2 0 3.500M13 4.500c-1 1.500 1 2 0 3.500"/>' },
  { id: 'other', name: 'Something else', w: null, h: null, keep: 'basic', note: 'Read the watts on its label.',
    icon: '<path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0zM12 16v5"/>' },
];

/** The kinds that can run on USB or DC with a lead, the same device and no mains socket: a router, a laptop, a CPAP machine with its maker's lead. */
export const DC_KINDS = KINDS.filter(k => k.dc).map(k => k.id);

export const kindOf = id => KINDS.find(k => k.id === id) || KINDS[KINDS.length - 1];
