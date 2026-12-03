#!/usr/bin/env python3
"""Build the reviewed 2026-09-23 catalog from official PDF extractions.
Inputs are read-only JSON from the acquisition cache. No database access.
Numerical overrides below were checked against the official product tables.
"""
import json, re, hashlib
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
RAW = ROOT / 'logs/thermtec-import/raw'
OUT = ROOT / 'server/data/thermtec/catalog.json'
BASE = 'https://www.thermeyetec.com/'
CHECKED = '2026-09-23'
PAGES = {'wild-pro': 'wild-pro-series-thermal-imaging-monocular/', 'cyclops3': 'cyclops3-0/', 'cyclone': 'cyclone-series/', 'wild-d': 'wild-d-series/', 'wild': 'wild-series/', 'cyclops-se': 'cyclops-se-series/', 'cyclops-d': 'cyclops-dseries/', 'cyclops': 'cyclops/', 'ibex': 'ibex-series-thermal-imaging-sight/', 'oryx': 'oryxl-series-thermal-imaging-sight/', 'vidar2': 'vidar-2-0-series/', 'ares2': 'ares-2-0-series/', 'ares': 'ares-aresproseries/', 'ares-lrf': 'ares-lrf/', 'vidar': 'vidarseries/', 'hunt-lrf': 'hunt-lrf-series/', 'hunt-pro': 'hunt-pro-series-thermal-clip-on/', 'hunt': 'hunt-series/', 'ventus': 'ventus-series-multi-spectrum-binocular/', 'h-m52': 'thermal-clip-on-hunt-eyepiece/', 'charger': 'thermal-clip-on-battery-charger/', 'battery': 'thermal-clip-on-battery-pack/', 'v-bag': 'binocular-harness/', 'outdoor': 'thermtec-outdoor-mobile-app/', 'smart': 'app-download/'}
FAMILIES = {'wild-pro': 'Wild Pro', 'cyclops3': 'Cyclops 3.0', 'cyclone': 'Cyclone', 'wild-d': 'Wild-D', 'wild': 'Wild / Wild LRF', 'cyclops-se': 'Cyclops SE', 'cyclops-d': 'Cyclops-D', 'cyclops': 'Cyclops / Cyclops Pro', 'ibex': 'Ibex', 'oryx': 'Oryx', 'vidar2': 'Vidar 2.0', 'ares2': 'Ares 2.0', 'ares': 'Ares', 'ares-lrf': 'Ares LRF', 'vidar': 'Vidar / Vidar LRF', 'hunt-lrf': 'Hunt LRF', 'hunt-pro': 'Hunt Pro', 'hunt': 'Hunt', 'ventus': 'Ventus', 'h-m52': 'Hunt Eyepiece', 'charger': 'Battery Charger', 'battery': 'Battery Pack', 'v-bag': 'Binocular Harness', 'outdoor': 'ThermTec Outdoor', 'smart': 'Smart Thermal'}
MONO = {'wild-pro', 'cyclops3', 'cyclone', 'wild-d', 'wild', 'cyclops-se', 'cyclops-d', 'cyclops'}
SCOPE = {'ibex', 'oryx', 'vidar2', 'ares2', 'ares', 'ares-lrf', 'vidar'}
CLIP = {'hunt-lrf', 'hunt-pro', 'hunt'}
CATEGORIES = {'thermal-monoculars': ('热成像单筒', 'Thermal Monoculars'), 'thermal-scopes': ('热成像瞄具', 'Thermal Scopes'), 'thermal-binoculars': ('热成像双筒', 'Thermal Binoculars'), 'eyepieces': ('目镜', 'Eyepieces'), 'ir-accessories': ('红外附件', 'IR Accessories'), 'thermal-imaging-software': ('热成像配套软件', 'Thermal Imaging Software')}
LABELS = {'Thermal resolution': '热成像分辨率', 'Pixel pitch': '像元间距', 'NETD': '热灵敏度 NETD', 'Spectral range': '光谱范围', 'Frame rate': '帧频', 'Objective lens': '物镜', 'Detection range': '探测距离', 'Field of view': '视场角', 'Magnification': '光学倍率', 'Digital zoom': '数字变焦', 'Eye relief': '出瞳距离', 'Exit pupil': '出瞳直径', 'Diopter': '屈光度', 'Display': '显示屏', 'Display resolution': '显示屏分辨率', 'Display size': '屏幕尺寸', 'Memory': '存储容量', 'Battery life': '续航时间', 'Battery': '电池', 'Protection': '防护等级', 'Weight': '重量', 'Dimensions': '外形尺寸', 'Laser rangefinder': '激光测距', 'Operating temperature': '工作温度', 'Wi-Fi / hotspot': '无线连接', 'USB': 'USB接口', 'Connection thread': '连接螺纹', 'Body material': '外壳材料', 'Bluetooth': '蓝牙', 'Visible resolution': '可见光分辨率', 'IR illuminator': '红外补光波长', 'Compatible devices': '兼容设备', 'Input': '输入', 'Output': '输出', 'Rating': '额定参数', 'Charge limit': '充电限制电压', 'Platform': '平台要求', 'Functions': '主要功能', 'Mount type': '安装接口', 'Ocular magnification': '目镜倍率'}
products = []

def slug(value):
    return re.sub('[^a-z0-9]+', '-', value.lower()).strip('-')

def load_doc(key):
    return json.loads((RAW / (key + '.json')).read_text())

def extras(key):
    """Only well-formed, unambiguous scalar fields. Never infer merged columns."""
    if not key:
        return {}
    document = load_doc(key)
    result = {}
    section = ''
    mapping = {'pixel pitch': 'Pixel pitch', 'netd': 'NETD', 'spectral range': 'Spectral range', 'frame rate': 'Frame rate', 'detection range': 'Detection range', 'objective lens': 'Objective lens', 'field of view': 'Field of view', 'magnification': 'Magnification', 'digital zoom': 'Digital zoom', 'eye relief': 'Eye relief', 'exit pupil': 'Exit pupil', 'diopter': 'Diopter', 'display size': 'Display size', 'inbuilt memory': 'Memory', 'built-in memory': 'Memory', 'battery life': 'Battery life', 'internal battery': 'Battery', 'battery type': 'Battery', 'protection level': 'Protection', 'ip rating': 'Protection', 'working temperature': 'Operating temperature', 'operating temperature': 'Operating temperature', 'weight, g': 'Weight', 'weitht, g': 'Weight', 'size, mm': 'Dimensions', 'dimension, mm': 'Dimensions', 'dimension,mm': 'Dimensions', 'size,mm': 'Dimensions', 'connection thread': 'Connection thread', 'body material': 'Body material', 'hotspot': 'Wi-Fi / hotspot', 'bluetooth': 'Bluetooth', 'type c': 'USB', 'type-c': 'USB', 'lrf': 'Laser rangefinder'}
    for pg in document['pages']:
        if pg['page'] != 3:
            continue
        for table in pg['tables']:
            for row in table:
                if len(row) != 2:
                    continue
                label, value = row
                if not label:
                    continue
                label = label.strip()
                if not value:
                    if label.lower() in ['microbolometer', 'display', 'thermal module', 'image display', 'optical module']:
                        section = label.lower()
                    continue
                if '\n' in label or '\n' in value:
                    continue
                normalized = re.sub('\\s+', ' ', label).lower()
                target = mapping.get(normalized)
                if normalized == 'resolution':
                    target = 'Display resolution' if section in ['display', 'image display'] else 'Thermal resolution'
                if normalized == 'resolution, pixel':
                    target = 'Display resolution'
                if normalized == 'type' and section in ['display', 'image display']:
                    target = 'Display'
                if target and len(value) < 160:
                    val = re.sub('\\s+', ' ', value).replace('x', '×') if 'resolution' in target else re.sub('\\s+', ' ', value)
                    if target == 'Weight' and (not val.lower().endswith('g')):
                        val += ' g'
                    result.setdefault(target, val)
    return result

def add(model, group, doc, params=None, notes=None, aliases=None):
    cat = 'thermal-monoculars' if group in MONO else 'thermal-scopes' if group in SCOPE | CLIP else 'thermal-binoculars' if group == 'ventus' else 'eyepieces' if group == 'h-m52' else 'thermal-imaging-software' if group in ['outdoor', 'smart'] else 'ir-accessories'
    typ = ('手持热成像单筒', 'handheld thermal monocular') if group in MONO else ('热成像瞄具', 'thermal imaging sight') if group in SCOPE else ('热成像前置夹瞄', 'thermal clip-on') if group in CLIP else ('多光谱双筒', 'multi-spectrum binocular') if group == 'ventus' else ('热成像配套应用', 'thermal imaging companion application') if group in ['outdoor', 'smart'] else CATEGORIES[cat]
    specs = extras(doc) if doc and group not in ['wild', 'wild-d', 'cyclops-d', 'cyclops', 'vidar', 'vidar2', 'ares', 'ares2'] else {}
    specs.update(params or {})
    for parameter_name in list(specs):
        if specs[parameter_name] is None:
            del specs[parameter_name]
    if group in MONO | SCOPE | CLIP | {'ventus'}:
        defaults = {'Pixel pitch': '12 µm', 'Frame rate': '50 Hz', 'Protection': 'IP67'}
        for parameter_name, parameter_value in defaults.items():
            specs.setdefault(parameter_name, parameter_value)
    metadata = {'key': doc, 'url': load_doc(doc)['url'], 'sha256': load_doc(doc)['sha256']} if doc else None
    products.append({'slug': slug('thermtec-' + model), 'model': model, 'group': group, 'family': FAMILIES[group], 'category_slug': cat, 'type_zh': typ[0], 'type_en': typ[1], 'source_url': BASE + PAGES[group], 'source_checked_at': CHECKED, 'document': metadata, 'parameters': specs, 'notes': notes or [], 'aliases': aliases or [], 'images': []})
for model, key, params in [('Wild 650DL Pro', 'wild650dlpro', {'Thermal resolution': '640×512', 'Objective lens': '25/50 mm, F0.9/F0.9', 'Display resolution': '1600×1200', 'Laser rangefinder': '1000 m'}), ('Wild 650L Pro', 'wild650lpro', {'Thermal resolution': '640×512', 'Laser rangefinder': None}), ('Wild 635L Pro', 'wild635lpro', {'Thermal resolution': '640×512', 'Laser rangefinder': None})]:
    add(model, 'wild-pro', key, params, [] if 'DL' in model else ['Official overview mentions 1200 m LRF while the technical table states 1000 m; range withheld pending manufacturer confirmation.'])
for model, key in [('Cyclops 335L 3.0', 'cyclops335l3'), ('Cyclops 635L 3.0', 'cyclops635l3')]:
    add(model, 'cyclops3', key, {'Laser rangefinder': '1000 m', 'Thermal resolution': '384×288' if '335' in model else '640×512', 'Display resolution': '1600×1200', 'NETD': '15 mK'})
for model, key, res, lens, rng, mag, life, weight in [('Cyclone 315', 'cyclone315', '384×288', '15 mm/F1.0', '750 m', '1.4×', '10 h', '255 g (without battery)'), ('Cyclone 325', 'cyclone', '384×288', '25 mm/F1.0', '1300 m', '2.4×', '10 h', '261 g (without battery)'), ('Cyclone 625', 'cyclone625', '640×512', '25 mm/F1.0', '1300 m', '1.4×', '8 h', '261 g (without battery)')]:
    add(model, 'cyclone', key, {'Thermal resolution': res, 'Objective lens': lens, 'Detection range': rng, 'Magnification': mag, 'Battery life': life, 'Weight': weight, 'NETD': '20 mK@300K', 'Display resolution': '1024×768', 'Memory': '32 GB', 'Dimensions': '136×76×54 mm', 'Battery': '18650×1, replaceable'})
for model_number, res, mag, life in [('350D', '384×288', '2.4×–4.8×', '10 h'), ('650D', '640×512', '1.4×–2.8×', '8 h')]:
    add('Wild ' + model_number, 'wild-d', 'wild-d', {'Thermal resolution': res, 'Objective lens': '25/50 mm, F0.9/F0.9', 'NETD': '18 mK@300K', 'Detection range': '1300/2600 m', 'Magnification': mag, 'Battery life': life, 'Display resolution': '1024×768', 'Memory': '64 GB', 'Weight': '647.5±15 g', 'Dimensions': '210×81×71 mm', 'Battery': '18650×1, replaceable'})
for model_number, res, lens, rng, mag, life, weight in [('325', '384×288', '25 mm/F0.8', '1300 m', '2.4×', '10 h', '470±5 g'), ('335', '384×288', '35 mm/F0.8', '1800 m', '3.3×', '10 h', '485±5 g'), ('635', '640×512', '35 mm/F0.8', '1800 m', '2.0×', '10 h', '475±5 g'), ('650', '640×512', '50 mm/F0.9', '2600 m', '2.8×', '8 h', '510±5 g'), ('335L', '384×288', '35 mm/F0.8', '1800 m', '3.3×', '10 h', '515±5 g'), ('635L', '640×512', '35 mm/F0.8', '1800 m', '2.0×', '10 h', '505±5 g'), ('650L', '640×512', '50 mm/F0.9', '2600 m', '2.8×', '8 h', '540±5 g')]:
    add('Wild ' + model_number, 'wild', 'wild', {'Thermal resolution': res, 'Objective lens': lens, 'NETD': '18 mK@300K', 'Detection range': rng, 'Magnification': mag, 'Battery life': life, 'Weight': weight + ' (without battery)', 'Display resolution': '1024×768', 'Memory': '64 GB', 'Battery': '18650×1, replaceable', **({'Laser rangefinder': '1000 m'} if model_number.endswith('L') else {})}, notes=['Web parameter table takes precedence over inconsistent merged cells in the older Wild LRF PDF.'] if model_number in ['335L', '635L'] else [])
add('Cyclops 335 SE', 'cyclops-se', 'cyclops-se', {'Thermal resolution': '384×288', 'Objective lens': '35 mm/F1.0', 'NETD': '20 mK@300K', 'Detection range': '1800 m', 'Display resolution': '1024×768', 'Memory': '64 GB', 'Battery life': '16 h', 'Weight': '522 g', 'Dimensions': '196.4×63.8×64.1 mm', 'Battery': '18650×2, internal'})
for model_number, res, lens, mag, weight in [('340D', '384×288', '20/40 mm, F1.0', '1.9×–3.8×', '550 g'), ('350D', '384×288', '25/50 mm, F1.0', '2.4×–4.8×', '600 g'), ('640D', '640×512', '20/40 mm, F1.0', '1.1×–2.2×', '550 g'), ('650D', '640×512', '25/50 mm, F1.0', '1.4×–2.8×', '600 g'), ('670D', '640×512', '35 mm/F0.9; 70 mm/F1.0', '2.0×–4.0×', '780±10 g')]:
    add('Cyclops ' + model_number, 'cyclops-d', 'cyclops-d', {'Thermal resolution': res, 'Objective lens': lens, 'NETD': '25 mK@300K', 'Magnification': mag, 'Display resolution': '1024×768', 'Memory': '32 GB', 'Battery life': '≥12 h', 'Battery': '18650×2, internal', 'Weight': weight, 'Digital zoom': '1–6×'}, aliases=['CP' + model_number])
for model_number, res, lens, mag in [('315', '384×288', '15 mm/F0.9', '1.4×'), ('319', '384×288', '19 mm/F1.0', '1.8×'), ('325', '384×288', '25 mm/F1.0', '2.4×'), ('335', '384×288', '35 mm/F1.0', '3.3×'), ('350', '384×288', '50 mm/F1.0', '4.8×'), ('635', '640×512', '35 mm/F1.0', '2.0×'), ('650', '640×512', '50 mm/F1.0', '2.8×')]:
    for pro in [False, True]:
        model = 'Cyclops ' + model_number + (' Pro' if pro else '')
        key = 'cyclops' + model_number + 'pro' if pro else 'cyclops'
        add(model, 'cyclops', key, {'Thermal resolution': res, 'Objective lens': lens, 'NETD': '≤25 mK' if pro else '≤40 mK@300K' if model_number[0] == '3' else '≤35 mK@300K', 'Magnification': mag, 'Display resolution': '1024×768', 'Memory': '16 GB', 'Battery life': '≥12 h', 'Battery': '18650×2, internal', 'Weight': '550 g (with battery)', 'Digital zoom': '1–6×'}, aliases=['CP' + model_number + (' Pro' if pro else '')])
for model_number in ['320L', '335L', '635L']:
    add('Ibex ' + model_number, 'ibex', 'ibex' + model_number.lower(), {'Thermal resolution': '640×512' if model_number[0] == '6' else '384×288', 'Display resolution': '1600×1200', 'Laser rangefinder': '1000 m'})
for model_number, lens, rng, mag, weight in [('635', '35 mm/F0.8', '1800 m', '2.0×', '1015±5 g (without battery)'), ('650', '50 mm/F0.9', '2600 m', '3.0×', '1070±5 g (without battery)')]:
    for lr in [False, True]:
        model = 'Oryx-L' + ('R' if lr else '') + ' ' + model_number
        doc = 'oryx-lr' + model_number if lr else 'oryx-l'
        values = {'Thermal resolution': '640×512', 'Objective lens': lens, 'Detection range': rng, 'NETD': '≤15 mK', 'Display resolution': '2560×2560', 'Display size': '1.03 inch', 'Memory': '64 GB', 'Battery life': '8 h', 'Battery': '21700×1, replaceable, 6000 mAh', 'Laser rangefinder': '1200 m'}
        add(model, 'oryx', doc, values)
for group, prefix in [('vidar2', 'Vidar'), ('ares2', 'Ares')]:
    for lrf in [False, True]:
        for model_number, res, lens, rng, mag, netd, life in [('335', '384×288', '35 mm/F1.0', '1800 m', '3.2×', '≤18 mK', '18 h'), ('360', '384×288', '20/60 mm/F1.0', '1000/3000 m', '1.8×/5.5×', '≤20 mK', '18 h'), ('650', '640×512', '50 mm/F1.0', '2600 m', '2.8×', '≤18 mK', '16 h'), ('660', '640×512', '20/60 mm/F1.0', '1000/3000 m', '1.1×/3.2×', '≤20 mK', '16 h')]:
            add(prefix + ' ' + model_number + ('L' if lrf else '') + ' 2.0', group, group, {'Thermal resolution': res, 'Objective lens': lens, 'Detection range': rng, 'NETD': netd, 'Magnification': mag, 'Display resolution': '1024×768', 'Memory': '64 GB', 'Battery life': life, 'Digital zoom': '1–4×', **({'Laser rangefinder': '1000 m'} if lrf else {})})
for lrf in [False, True]:
    for model_number, res, lens, mag in [('335', '384×288', '35 mm/F1.0', '3.2×'), ('360', '384×288', '20/60 mm/F1.0', '1.8×/5.5×'), ('635', '640×512', '35 mm/F1.0', '1.9×'), ('660', '640×512', '20/60 mm/F1.0', '1.1×/3.2×')]:
        add('Ares ' + model_number + ('L' if lrf else ''), 'ares-lrf' if lrf else 'ares', 'ares' + model_number + 'l' if lrf else 'ares', {'Thermal resolution': res, 'Objective lens': lens, 'Magnification': mag, 'NETD': '≤35 mK', 'Display resolution': '1024×768', 'Memory': '16 GB', 'Battery life': '6 h', 'Battery': '18650 or 18500, replaceable', 'Digital zoom': '1–5×', **({'Laser rangefinder': '1000 m'} if lrf else {})})
for lrf in [False, True]:
    for model_number, res, lens, mag, weight in [('335', '384×288', '35 mm/F1.0', '3.2×', '591 g'), ('350', '384×288', '50 mm/F1.0', '4.6×', '646 g'), ('360', '384×288', '20/60 mm/F1.0', '1.8×/5.5×', '880 g'), ('635', '640×512', '35 mm/F1.0', '1.9×', '591 g'), ('650', '640×512', '50 mm/F1.0', '2.7×', '646 g'), ('660', '640×512', '20/60 mm/F1.0', '1.1×/3.2×', '880 g')]:
        add('Vidar ' + model_number + ('L' if lrf else ''), 'vidar', 'vidar', {'Thermal resolution': res, 'Objective lens': lens, 'Magnification': mag, 'NETD': '≤25 mK', 'Display resolution': '1024×768', 'Memory': '64 GB', 'Battery life': '14 h' if model_number[0] == '3' else '13 h', 'Battery': '18650×2, replaceable', 'Digital zoom': '1–5×', **({'Laser rangefinder': '1200 m'} if lrf else {'Weight': weight})})
for model_number, focal_length, magnification, weight, battery_life, dimensions in [('319', '19 mm', '1.8×', '556 g', '14 h', '160×60×70 mm'), ('319L', '19 mm', '1.6×', '596 g', '11 h', '160×90×70 mm'), ('325', '25 mm', '2.4×', '566 g', '14 h', '160×60×70 mm'), ('325L', '25 mm', '2.4×', '606 g', '11 h', '160×90×70 mm')]:
    add('Vidar ' + model_number, 'vidar', 'vidar' + model_number.lower(), {'Thermal resolution': '384×288', 'Objective lens': focal_length, 'Magnification': magnification, 'NETD': '≤25 mK', 'Display resolution': '1024×768', 'Memory': '64 GB', 'Battery life': battery_life, 'Battery': '18650×2, replaceable', 'Digital zoom': '1–5×', 'Weight': weight, 'Dimensions': dimensions}, notes=['The PDF overview states 14 h while its specification table states 11 h; table value retained.'] if model_number == '325L' else [])
for model_number in ['635L', '650L']:
    add('Hunt ' + model_number, 'hunt-lrf', 'hunt' + model_number.lower(), {'Thermal resolution': '640×512', 'Display resolution': '1920×1080', 'Laser rangefinder': '1000 m'})
for model_number in ['335', '635', '650']:
    add('Hunt ' + model_number + ' Pro', 'hunt-pro', 'hunt' + model_number + 'pro', {'Thermal resolution': '384×288' if model_number == '335' else '640×512', 'Objective lens': ('50' if model_number == '650' else '35') + ' mm/F0.9', 'NETD': '≤15 mK', 'Display resolution': '1920×1080', 'Memory': '64 GB', 'Battery life': '7 h' if model_number == '335' else '6 h', 'Weight': '399 g' if model_number != '650' else '400 g', 'Connection thread': 'M52×0.75'})
for model_number, res, lens, rng in [('335', '384×288', '35 mm', '1800 m'), ('650', '640×512', '50 mm', '2600 m')]:
    add('Hunt ' + model_number, 'hunt', 'hunt' + model_number, {'Thermal resolution': res, 'Objective lens': lens, 'Detection range': rng, 'NETD': '≤20 mK', 'Display resolution': '1024×768', 'Memory': '64 GB', 'Battery life': '7 h' if model_number == '335' else '6 h', 'Weight': '400 g', 'Connection thread': 'M52×0.75', 'Dimensions': '125×65×77 mm', 'Digital zoom': '1×'}, notes=['Overview mentions 1750 m, parameter table states 1800 m; the table value is retained.'] if model_number == '335' else [])
for model_number in ['635L', '650L']:
    add('Ventus ' + model_number, 'ventus', 'ventus' + model_number.lower(), {'Thermal resolution': '640×512', 'Objective lens': ('35' if model_number == '635L' else '50') + ' mm/F0.9', 'Display resolution': '1600×1200', 'Visible resolution': '3536×3536', 'IR illuminator': '850/940 nm, switchable', 'NETD': '<15 mK@300K', 'Memory': '64 GB', 'Battery life': '6 h', 'Laser rangefinder': '1000 m', 'Detection range': '1800 m' if model_number == '635L' else '2600 m'})
add('H-M52 Hunt Eyepiece', 'h-m52', 'h-m52', {'Ocular magnification': '3×', 'Exit pupil': '6 mm', 'Eye relief': '15 mm', 'Diopter': '±5D', 'Mount type': 'M52×0.75', 'Dimensions': '57×43 mm', 'Weight': '86±2 g', 'Compatible devices': 'Hunt / Hunt Pro / Hunt LRF'}, aliases=['H-M52'])
add('PBC-5V2A-D1 Battery Charger', 'charger', 'charger', {'Dimensions': '57×50×18 mm', 'Weight': '32 g', 'Input': '5 V, 3 A', 'Output': '4.4 V, 1.5 A', 'Compatible devices': 'PBC-4.4V-3200 battery; Hunt Pro / Hunt LRF'}, aliases=['PBC-5V2A-D1'])
add('PBC-4.4V-3200 Battery Pack', 'battery', 'battery', {'Rating': '3.85 V DC / 3.2 Ah / 12.32 Wh', 'Charge limit': '4.4 V', 'Dimensions': '55×49×13 mm', 'Weight': '59 g', 'Compatible devices': 'Hunt Pro / Hunt LRF'}, notes=['Webpage rating and charging voltage used; the PDF rows contain misplaced dimensions/weight values.'], aliases=['PBC-4.4V-3200'])
add('V-Bag Binocular Harness', 'v-bag', 'v-bag', {'Weight': '493 g', 'Body material': 'Oxford cloth & Polyester cloth', 'Compatible devices': 'Ventus Series'}, notes=['Official dimensions read 175×900×2200 mm, which appear implausible for a binocular harness. Dimensions withheld pending manufacturer confirmation.'], aliases=['V-Bag'])
add('ThermTec Outdoor', 'outdoor', None, {'Platform': 'iOS 15.6+; Android 8.0+', 'Functions': 'Live view; remote control; file transfer; firmware updates; service and warranty management'})
add('Smart Thermal', 'smart', None, {'Functions': 'Live view; GPS track; file download; offline firmware updates; ballistic presets'})
images = {'Wild 650DL Pro': '20260123/1f4fac30beef8a3579e3e48ea820c8c2.png', 'Cyclops 635L 3.0': '20260903/4e157f3154eaa1a0d74e919b7eb19a8b.png', 'Wild 335L': '20240606/60eb36269add9b7a8c2e8a94d448a44a.png', 'Cyclops 315': '20240327/01e20e9a3f60f0002c24296960d83f4e.png', 'Wild 350D': '20240829/1c74e392536e5ff9ec5dd22cb3f755dd.png', 'Cyclops 335 SE': '20241119/8604c6162493ed728be5202cb0b878f3.png', 'Cyclops 340D': '20240426/0688b9a947cf5017057a1e92a7b6be42.png', 'Ibex 635L': '20260903/c6cb71efcddba2030e65b36aada0bf3e.png', 'Vidar 335': '20240415/421e028a8c4aeadce646b74c545e9af2.png', 'Hunt 335': '20240123/869be8772421c130a22a8a73da664156.png', 'Oryx-LR 635': '20260324/3c60862e998ec4d70c49f3af10ae6ce1.png', 'Oryx-LR 650': '20260324/1b41d2766ccb5852601b27e4cc89a68c.png', 'H-M52 Hunt Eyepiece': '20260121/5b88a45232bde1597928d3c001f81b88.png', 'PBC-5V2A-D1 Battery Charger': '20250519/c2d558a9ce9f289b669973cb2c32501b.png', 'PBC-4.4V-3200 Battery Pack': '20250519/a48231a6a61cf4aa18a57397ac216b13.png', 'V-Bag Binocular Harness': '20260508/e01f7cda80e8c71c4052607fd70e1ca1.png', 'ThermTec Outdoor': '20250227/bcf9885ab992c563c3626a6be350d6a4.png', 'Smart Thermal': '20231227/32a8530cb5b61ee274cd1caf2ceb1ef7.png'}
extra_images = ROOT / 'server/data/thermtec/images.json'
if extra_images.exists():
    images.update(json.loads(extra_images.read_text()))
for product in products:
    if product['group'] == 'vidar2' and 'Laser rangefinder' in product['parameters']:
        product['parameters']['Laser rangefinder'] = '1200 m'
    if product['group'] == 'ares-lrf':
        product['parameters'].update({'NETD': '≤25 mK', 'Battery life': {'Ares 335L': '12 h', 'Ares 360L': '12 h', 'Ares 635L': '11 h', 'Ares 660L': '12/11 h'}[product['model']], 'Battery': '18650 or 18500, replaceable; 5000 mAh internal rechargeable battery'})
    if product['model'] == 'Ibex 635L':
        product['notes'].append('The product webpage specifies 640×512, but its PDF incorrectly lists 384×288; webpage resolution retained.')
    if product['group'] == 'cyclops3':
        product['parameters'].update({'Objective lens': '35 mm/F0.8', 'Detection range': '1800 m', 'Battery life': '7 h' if '335' in product['model'] else '6 h', 'Battery': '18650×1, replaceable', 'Weight': '435±5 g', 'Dimensions': '187×56×71 mm'})
    if product['group'] == 'hunt-lrf':
        product['parameters'].update({'NETD': '≤15 mK', 'Detection range': '1800 m' if '635' in product['model'] else '2600 m', 'Memory': '64 GB', 'Battery life': '5 h', 'Dimensions': '137×82×86 mm'})
for product in products:
    if product['model'] in images:
        product['images'] = [BASE + 'upload/image/' + images[product['model']]]
    assert product['parameters'], product['model']
assert len(products) == 99, len(products)
assert len({product['slug'] for product in products}) == len(products)
assert set(PAGES) == {product['group'] for product in products}
OUT.write_text(json.dumps({'format_version': 1, 'source': BASE + 'product/', 'checked_at': CHECKED, 'expected_products': 99, 'expected_groups': 25, 'categories': CATEGORIES, 'labels_zh': LABELS, 'products': products}, ensure_ascii=False, indent=2) + '\n')
print(json.dumps({'products': len(products), 'groups': len(set((product['group'] for product in products))), 'with_images': sum((bool(product['images']) for product in products)), 'with_notes': sum((bool(product['notes']) for product in products))}, ensure_ascii=False))
