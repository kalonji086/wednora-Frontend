import argparse
import base64
from collections import Counter
import json
import mimetypes
import posixpath
import re
import zipfile
from pathlib import Path
from xml.etree import ElementTree as ET


NS = {
    'a': 'http://schemas.openxmlformats.org/drawingml/2006/main',
    'p': 'http://schemas.openxmlformats.org/presentationml/2006/main',
    'r': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
}
EMU_PER_POINT = 12700
EMU_PER_INCH = 914400

NAME_RULES = {
    '01-lavande-kerala': [('ജയകൃഷ്ണൻ', 'bride'), ('നന്ദന', 'groom')],
    '02-save-the-date-floral': [],
    '03-orange-emma-daniel': [('Emma', 'bride'), ('Daniel', 'groom')],
    '04-or-julie-michael': [('Julie Jones', 'bride'), ('Michael Young', 'groom')],
    '05-engagement-vert': [('OYELEKE TOSIN', 'bride'), ('ADELEKE JOHNSON', 'groom')],
    '06-engagement-arabe': [('ربيع', 'bride'), ('مريم', 'groom')],
    '07-bordeaux-or': [('Agyeiwaa', 'bride'), ('FRANCISCA', 'bride'), ('Atta', 'groom'), ('EMMANUEL', 'groom')],
    '08-mariage-coutumier': [('Marie', 'bride'), ('Pierre', 'bride'), ('Jacques', 'groom'), ('André', 'groom')],
    '09-save-the-date-noir': [('HADASSAS', 'bride'), ('FRANCK', 'groom')],
    '10-or-blanc-deborah': [('DEBORAH', 'bride'), ('SUNDAY', 'bride'), ('STEPHEN', 'groom'), ('IKPOMWOSA', 'groom')],
    '11-save-the-date-bordeaux': [('Kennedy', 'groom'), ('KUMI-OSEI', 'groom'), ('Emily', 'bride'), ('OWUSU', 'bride')],
    '12-lotus-indien': [('Gitanjali', 'bride'), ('Rushikesh', 'groom')],
    '13-ivoire-portugais': [('Adnan', 'groom'), ('Angélica', 'bride')],
    '14-modele-vierge-rouge': [('Prénom', 'bride'), ('Prénom', 'groom')],
    '15-takku-diakh': [],
    '16-yoruba-bordeaux': [('Chukwudi', 'groom'), ('Pascal', 'groom'), ('Beatrice', 'bride'), ('Ndubuisi', 'bride')],
    '17-save-the-date-photo': [('EMMANUEL', 'groom'), ('SANDRA', 'bride')],
    '18-coeur-vert-blinks-naomi': [('Blinks', 'groom'), ('Naomi', 'bride')],
    '19-bleu-or-frank-mavis': [('Frank Asamoah', 'groom'), ('Mavis Acheampong', 'bride')],
    '20-rouge-or-camara-diarra': [('Souleymane', 'groom'), ('CAMARA', 'groom'), ('Moussokoro', 'bride'), ('DIARRA', 'bride')],
    '21-violet-or-jenil-abram': [('Jenil', 'groom'), ('QUAYSON', 'groom'), ('Abram', 'bride'), ('YAWSKOVI', 'bride')],
    '22-roses-walima': [('Hanif Khan', 'groom'), ('Layla Ali', 'bride')],
    '23-blanc-or-hafsoh-mustapha': [('HAFSOH', 'bride'), ('MUSTAPHA', 'groom')],
    '24-save-the-date-telephone': [('ARIANNA', 'bride'), ('MICHAEL', 'groom')],
    '25-blanc-or-george-salomey': [('George', 'groom'), ('Salomey', 'bride')],
    '26-bleu-ayesha-hamza': [('Ayesha', 'bride'), ('Hamza', 'groom')],
    '27-ivoire-or-modele': [("Bride's Name", 'bride'), ("Groom's Name", 'groom')],
    'Invitation_1_Flyer_Events_by_Bestify': [],
    'Invitation_2_Lavande_Kerala': [('ജയകൃഷ്ണൻ', 'bride'), ('നന്ദന', 'groom')],
    'Invitation_3_Mariage_civil_vert_or': [('Victoire', 'bride'), ('Steve', 'groom')],
    'Invitation_4_Mariage_traditionnel_sauge_or': [('Oluwadamilola', 'bride'), ('Oluwadamilare', 'groom')],
}

VENUE_RULES = {
    '03-orange-emma-daniel': ['THE GRAND HOTEL', '123 Celebration Lane', 'Windhoek, Namibia'],
    '05-engagement-vert': [
        'No. 1 Oriade road,', 'area, Osogbo,', 'Osun State',
        'The Apostolic Church,', 'Surulere, Osongbo, Osun', 'State',
    ],
    '06-engagement-arabe': ['LOCATION:El Maleka Hall -', 'Ibshaway'],
    '07-bordeaux-or': ['CONCERT HOUSE', 'SEIKWA'],
    '08-mariage-coutumier': ["A l'Eglise l'Amour du Seigneur Jesus", 'Rue Pelion, Saint-Marc, Haïti (en face FHDH)'],
    '10-or-blanc-deborah': ['GOLDEN ELITE HALL,', 'ROYAL ESTATE ROAD,', 'BENIN CITY,'],
    '11-save-the-date-bordeaux': ['@ Assemblies of God, Ghana', 'Oxford street, Osu'],
    '12-lotus-indien': ['Renuka Lawns Resort', 'Dabhadi Shiv Road,', 'Sajgaon, Malegaon'],
    '13-ivoire-portugais': ['Igreja Santa Terezinha', 'BAIRRO PIRANGA, JUAZEIRO - BAHIA'],
    '14-modele-vierge-rouge': ['Lieu de la cérémonie', 'Adresse, Ville'],
    '16-yoruba-bordeaux': ['ST JAMES CATHOLIC CHURCH', 'KSA GROUP OF SCHOOLS', '(Beside evergreen estate)'],
    '17-save-the-date-photo': ['@ ANWIANKWANTA-', 'ABENKYIM,NEAR GOIL', 'FILLING STATION'],
    '18-coeur-vert-blinks-naomi': ['ESERESO', 'ADAGYA, KUMASI'],
    '19-bleu-or-frank-mavis': ['The Church Of Pentecos - Kukuom,'],
    '20-rouge-or-camara-diarra': ['MAGNAMBOUGOU'],
    '21-violet-or-jenil-abram': ['@ THE MARRIOTTE HOTEL,', 'GREATER ACCRA, GHANA'],
    '22-roses-walima': ['LOCATION'],
    '23-blanc-or-hafsoh-mustapha': ['Philbeth School Agumo, Okoafo,', 'Badagry Express Way, Lagos', 'State'],
    '25-blanc-or-george-salomey': ['@ THE CHURCH PREMISES', 'ASSEMBLIES OF GOD, MARIVILE', 'HOMES,   MANET-TESHIE   LINK,', 'GREATER ACCRA'],
    '26-bleu-ayesha-hamza': ['ROYAL PALACE', 'CANAL ROAD, LAHORE'],
    '27-ivoire-or-modele': ['Venue Name', '1234 WEDDING LANE', 'YOUR CITY, STATE 12345'],
    'Invitation_2_Lavande_Kerala': ['മങ്കര പ്രിയദർശിനി ഓഡിറ്റോറിയത്തിൽ', 'പ്രിയദർശിനി', 'ഓഡിറ്റോറിയം'],
    'Invitation_3_Mariage_civil_vert_or': ['Mairie de Yaoundé I', 'salle de fête', 'SIMAYA à côté du foyer', 'Bansoa de Tongolo'],
    'Invitation_4_Mariage_traditionnel_sauge_or': ['ADMUS HOTEL', 'SUITE, EDE'],
}

TIME_RULES = {
    '01-lavande-kerala': ['5.00 PM മുതൽ 8.00 PM വരെ'],
    '03-orange-emma-daniel': ['2:00 PM'],
    '05-engagement-vert': ['7:00AM PROMPT', '10:00 AM PROMPT'],
    '06-engagement-arabe': ['AT 8:00 pm'],
    '07-bordeaux-or': ['10:30AM'],
    '08-mariage-coutumier': ['15H30'],
    '10-or-blanc-deborah': ['10AM'],
    '11-save-the-date-bordeaux': ['10:00AM prompt'],
    '13-ivoire-portugais': ['ÀS 20:00 HRS'],
    '16-yoruba-bordeaux': ['Time: 8am', 'Time: 2pm'],
    '17-save-the-date-photo': ['9:00AM', 'PROMPT'],
    '19-bleu-or-frank-mavis': ['10:00 am'],
    '21-violet-or-jenil-abram': ['10AM GMT'],
    '22-roses-walima': ['AT 10:00 AM'],
    '23-blanc-or-hafsoh-mustapha': ['10AM', 'PROMPT'],
    '25-blanc-or-george-salomey': ['12', 'PM', 'GMT'],
    '26-bleu-ayesha-hamza': ['AT 7:00 PM'],
    'Invitation_2_Lavande_Kerala': ['5.00 PM മുതൽ 8.00 PM വരെ'],
    'Invitation_3_Mariage_civil_vert_or': ['14h00', '19h00'],
    'Invitation_4_Mariage_traditionnel_sauge_or': ['@10AM'],
}

DATE_RULES = {
    '01-lavande-kerala': ['2026 മെയ് 01 വെള്ളിയാഴ്ച'],
    '02-save-the-date-floral': ['SUN ', '  03  ', '2024'],
    '03-orange-emma-daniel': ['NOV 15', '2026', 'SATURDAY'],
    '04-or-julie-michael': ['WEDNESDAY', '23 DECEMBER 2026'],
    '05-engagement-vert': ['12th September, 2026'],
    '06-engagement-arabe': ['الثلاثاء', '11', 'أغسطس', '2026', '11.08.2026'],
    '07-bordeaux-or': ['11', 'OCTOBER', '2025'],
    '08-mariage-coutumier': ['SAMEDI', '25 AOUT'],
    '09-save-the-date-noir': ['12/ DEC/ 2025'],
    '10-or-blanc-deborah': ['SATURDAY 19TH DECEMBER 2026'],
    '11-save-the-date-bordeaux': ['SAT, 29TH JUNE, 2024'],
    '13-ivoire-portugais': ['DOMINGO', '12', 'JULHO', '2025'],
    '14-modele-vierge-rouge': ['Samedi 00 Mois 2026'],
    '15-takku-diakh': ['Date • Heure • Lieu'],
    '16-yoruba-bordeaux': ['SATURDAY,25TH', 'JULY, 2026'],
    '17-save-the-date-photo': [],
    '18-coeur-vert-blinks-naomi': ['SATURDAY', '7TH', 'JULY'],
    '19-bleu-or-frank-mavis': ['29th August, 2026'],
    '20-rouge-or-camara-diarra': ['27 SEPTEMBRE 2026'],
    '21-violet-or-jenil-abram': ['30', 'SEPT', '2024'],
    '22-roses-walima': ['SATURDAY', '29', 'DECEMBER'],
    '23-blanc-or-hafsoh-mustapha': ['SUN.', '24TH', 'AUG.', '2025'],
    '24-save-the-date-telephone': [],
    '25-blanc-or-george-salomey': ['SAT, 25TH', 'OCT. 2024'],
    '26-bleu-ayesha-hamza': ['SUNDAY', '20', 'APRIL 2026'],
    '27-ivoire-or-modele': ['SATURDAY', 'MAY', '22', '2027', 'MARCH 1, 2027'],
    'Invitation_2_Lavande_Kerala': ['2026 മെയ് 01 വെള്ളിയാഴ്ച'],
    'Invitation_3_Mariage_civil_vert_or': ['Vendredi', '04', 'Avril'],
    'Invitation_4_Mariage_traditionnel_sauge_or': ['SATURDAY', '13TH JUNE, 2026'],
}

VENUE_FIELDS = {
    '03-orange-emma-daniel': 'venue',
    '05-engagement-vert': 'address',
    '06-engagement-arabe': 'venue',
    '07-bordeaux-or': 'venue',
    '08-mariage-coutumier': 'venue',
    '10-or-blanc-deborah': 'venue',
    '11-save-the-date-bordeaux': 'venue',
    '12-lotus-indien': 'venue',
    '13-ivoire-portugais': 'venue',
    '14-modele-vierge-rouge': 'venue',
    '16-yoruba-bordeaux': 'venue',
    '17-save-the-date-photo': 'venue',
    '18-coeur-vert-blinks-naomi': 'venue',
    '19-bleu-or-frank-mavis': 'venue',
    '20-rouge-or-camara-diarra': 'venue',
    '21-violet-or-jenil-abram': 'venue',
    '22-roses-walima': 'venue',
    '23-blanc-or-hafsoh-mustapha': 'venue',
    '25-blanc-or-george-salomey': 'venue',
    '26-bleu-ayesha-hamza': 'venue',
    '27-ivoire-or-modele': 'venue',
    'Invitation_2_Lavande_Kerala': 'venue',
    'Invitation_3_Mariage_civil_vert_or': 'venue',
    'Invitation_4_Mariage_traditionnel_sauge_or': 'venue',
}


def local_name(tag):
    return tag.rsplit('}', 1)[-1]


def child(parent, name):
    return next((element for element in list(parent) if local_name(element.tag) == name), None)


def descendants(parent, name):
    return [element for element in parent.iter() if local_name(element.tag) == name]


def parse_int(value, default=0):
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


def shape_bounds(shape, picture=False):
    properties = child(shape, 'spPr') if not picture else child(shape, 'spPr')
    transform = child(properties, 'xfrm') if properties is not None else None
    offset = child(transform, 'off') if transform is not None else None
    extent = child(transform, 'ext') if transform is not None else None
    if offset is None or extent is None:
        return 0, 0, 0, 0
    return (
        parse_int(offset.attrib.get('x')),
        parse_int(offset.attrib.get('y')),
        parse_int(extent.attrib.get('cx')),
        parse_int(extent.attrib.get('cy')),
    )


def color_from(parent, theme_colors, fallback=None):
    if parent is None:
        return fallback
    for element in parent.iter():
        name = local_name(element.tag)
        if name == 'srgbClr':
            return '#' + element.attrib.get('val', '000000')
        if name == 'sysClr':
            return '#' + element.attrib.get('lastClr', '000000')
        if name == 'schemeClr':
            return theme_colors.get(element.attrib.get('val'), fallback)
    return fallback


def theme_data(archive):
    result = {}
    fonts = []
    theme_path = next((name for name in archive.namelist() if re.fullmatch(r'ppt/theme/theme\d+\.xml', name)), None)
    if not theme_path:
        return result, fonts
    root = ET.fromstring(archive.read(theme_path))
    for scheme in descendants(root, 'clrScheme'):
        for item in list(scheme):
            value = color_from(item, {}, None)
            if value:
                result[local_name(item.tag)] = value
    for latin in descendants(root, 'latin'):
        face = latin.attrib.get('typeface')
        if face and face not in fonts:
            fonts.append(face)
    return result, fonts


def run_style(run, theme_colors, theme_fonts):
    props = run if local_name(run.tag) in ('rPr', 'defRPr', 'endParaRPr') else (
        child(run, 'rPr') or child(run, 'defRPr') or child(run, 'endParaRPr')
    )
    if props is None:
        return {}
    font = child(props, 'latin')
    family = font.attrib.get('typeface') if font is not None else None
    size = parse_int(props.attrib.get('sz'))
    style = {}
    if family:
        style['font-family'] = family + (',' + ','.join(theme_fonts) if theme_fonts else '')
    elif theme_fonts:
        style['font-family'] = theme_fonts[0]
    if size:
        style['font-size'] = f'{size * EMU_PER_POINT / 100:.2f}'
    fill = child(props, 'solidFill')
    color = color_from(fill, theme_colors)
    if color:
        style['fill'] = color
    if props.attrib.get('b') == '1':
        style['font-weight'] = 'bold'
    if props.attrib.get('i') == '1':
        style['font-style'] = 'italic'
    if props.attrib.get('u') not in (None, 'none'):
        style['text-decoration'] = 'underline'
    return style


def style_attr(style):
    return ';'.join(f'{key}:{value}' for key, value in style.items())


def read_shape_text(shape):
    tx_body = child(shape, 'txBody')
    if tx_body is None:
        return '', []
    paragraphs = []
    parts = []
    for paragraph in descendants(tx_body, 'p'):
        runs = []
        for element in list(paragraph):
            kind = local_name(element.tag)
            if kind in ('r', 'fld'):
                text = ''.join((node.text or '') for node in descendants(element, 't'))
                if text:
                    runs.append((text, element))
                    parts.append(text)
            elif kind == 'br':
                runs.append(('\n', element))
                parts.append('\n')
        paragraphs.append((paragraph, runs))
    return ''.join(parts).strip(), paragraphs


def apply_text_rules(slug, text):
    original = text
    name_rules = NAME_RULES.get(slug, [])
    repeated_names = {source for source, count in Counter(source for source, _field in name_rules).items() if count > 1}
    for source, field in name_rules:
        if source and source.casefold() in text.casefold():
            text = re.sub(
                re.escape(source),
                f'{{{{{field}}}}}',
                text,
                count=1 if source in repeated_names else 0,
                flags=re.IGNORECASE,
            )

    for source in DATE_RULES.get(slug, []):
        if source and source.casefold() in original.casefold():
            if source.isdigit() and len(source) == 4:
                token = 'year'
            elif re.fullmatch(r'\s*\d{1,2}(?:st|nd|rd|th)?\s*', source, re.I):
                token = 'day'
            elif re.fullmatch(r'[A-Za-zÀ-ÿ.]+', source) and source.upper().strip('.') in {
                'SUN', 'SUN.', 'SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY',
                'FRIDAY', 'SATURDAY', 'SAMEDI', 'VENDREDI', 'DOMINGO', 'الثلاثاء',
            }:
                token = 'weekday'
            elif re.fullmatch(r'[A-Za-zÀ-ÿ.]+', source) and source.upper().strip('.') in {
                'JAN', 'JANUARY', 'FEB', 'FEBRUARY', 'MAR', 'MARCH', 'APR', 'APRIL',
                'MAY', 'JUN', 'JUNE', 'JUL', 'JULY', 'AUG', 'AUGUST', 'SEP', 'SEPT',
                'SEPTEMBER', 'OCT', 'OCTOBER', 'NOV', 'NOVEMBER', 'DEC', 'DECEMBER',
                'JANVIER', 'FÉVRIER', 'MARS', 'AVRIL', 'MAI', 'JUIN', 'JUILLET',
                'AOÛT', 'SEPTEMBRE', 'OCTOBRE', 'NOVEMBRE', 'DÉCEMBRE', 'JULHO', 'أغسطس',
            }:
                token = 'month'
            else:
                token = 'eventDate'
            text = re.sub(re.escape(source), f'{{{{{token}}}}}', text, flags=re.IGNORECASE)

    for source in TIME_RULES.get(slug, []):
        if source and source.casefold() in original.casefold():
            text = re.sub(re.escape(source), '{{eventTime}}', text, flags=re.IGNORECASE)

    venue_sources = VENUE_RULES.get(slug, [])
    for index, source in enumerate(venue_sources):
        if source and source.casefold() in original.casefold():
            field = 'venue' if index == 0 else 'address'
            text = re.sub(re.escape(source), f'{{{{{field}}}}}', text, flags=re.IGNORECASE)
    return text if text != original else None


def get_text_style(shape, theme_colors, theme_fonts):
    tx_body = child(shape, 'txBody')
    body = child(tx_body, 'bodyPr') if tx_body is not None else None
    paragraphs = descendants(tx_body, 'p') if tx_body is not None else []
    paragraph = paragraphs[0] if paragraphs else None
    ppr = child(paragraph, 'pPr') if paragraph is not None else None
    first_run = next((element for element in paragraph.iter() if local_name(element.tag) in ('rPr', 'defRPr')), None) if paragraph is not None else None
    style = run_style(first_run, theme_colors, theme_fonts) if first_run is not None else {}
    align = ppr.attrib.get('algn') if ppr is not None else None
    anchor = body.attrib.get('anchor') if body is not None else None
    return style, align, anchor, body


def svg_text(shape, x, y, width, height, theme_colors, theme_fonts, slug):
    source, paragraphs = read_shape_text(shape)
    if not source:
        return ''
    override = apply_text_rules(slug, source)
    style, align, anchor, body = get_text_style(shape, theme_colors, theme_fonts)
    inset_left = parse_int(body.attrib.get('lIns') if body is not None else None, 91440)
    inset_right = parse_int(body.attrib.get('rIns') if body is not None else None, 91440)
    inset_top = parse_int(body.attrib.get('tIns') if body is not None else None, 45720)
    inset_bottom = parse_int(body.attrib.get('bIns') if body is not None else None, 45720)
    tx = x + inset_left
    text_anchor = {'ctr': 'middle', 'r': 'end'}.get(align, 'start')
    if text_anchor == 'middle':
        tx = x + width / 2
    elif text_anchor == 'end':
        tx = x + width - inset_right

    font_size = float(style.get('font-size', str(18 * EMU_PER_POINT)))
    estimated_height = max(font_size * 1.2, font_size * 1.2 * len(paragraphs))
    if anchor == 'ctr':
        ty = y + inset_top + max(0, (height - inset_top - inset_bottom - estimated_height) / 2) + font_size
    elif anchor == 'b':
        ty = y + height - inset_bottom - estimated_height + font_size
    else:
        ty = y + inset_top + font_size

    if override is not None:
        return f'<text x="{tx:.0f}" y="{ty:.0f}" text-anchor="{text_anchor}" style="{style_attr(style)}">{escape_xml(override)}</text>'

    output = []
    baseline = ty
    for paragraph, runs in paragraphs:
        ppr = child(paragraph, 'pPr')
        current_align = ppr.attrib.get('algn') if ppr is not None else align
        current_anchor = {'ctr': 'middle', 'r': 'end'}.get(current_align, text_anchor)
        output.append(f'<text x="{tx:.0f}" y="{baseline:.0f}" text-anchor="{current_anchor}" style="{style_attr(style)}">')
        for text, run in runs:
            if text == '\n':
                continue
            run_props = next((element for element in run.iter() if local_name(element.tag) in ('rPr', 'defRPr', 'endParaRPr')), None)
            run_attrs = style_attr(run_style(run_props, theme_colors, theme_fonts)) if run_props is not None else ''
            attr = f' style="{run_attrs}"' if run_attrs else ''
            output.append(f'<tspan{attr}>{escape_xml(text)}</tspan>')
        output.append('</text>')
        baseline += font_size * 1.15
    return ''.join(output)


def escape_xml(value):
    return (value.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
            .replace('"', '&quot;').replace("'", '&apos;'))


def shape_svg(shape, theme_colors):
    x, y, width, height = shape_bounds(shape)
    if width <= 0 or height <= 0:
        return ''
    sp_pr = child(shape, 'spPr')
    geometry = child(sp_pr, 'prstGeom') if sp_pr is not None else None
    preset = geometry.attrib.get('prst', 'rect') if geometry is not None else 'rect'
    fill = color_from(child(sp_pr, 'solidFill') if sp_pr is not None else None, theme_colors, 'none')
    line = child(sp_pr, 'ln') if sp_pr is not None else None
    stroke = color_from(child(line, 'solidFill') if line is not None else None, theme_colors, 'none')
    stroke_width = parse_int(line.attrib.get('w') if line is not None else None)
    if preset == 'line':
        return f'<line x1="{x}" y1="{y}" x2="{x + width}" y2="{y + height}" stroke="{stroke}" stroke-width="{stroke_width or 12700}"/>'
    if preset in ('ellipse', 'arc'):
        element = f'<ellipse cx="{x + width / 2:.0f}" cy="{y + height / 2:.0f}" rx="{width / 2:.0f}" ry="{height / 2:.0f}"'
    else:
        radius = min(width, height) * 0.06 if preset in ('roundRect', 'round1Rect') else 0
        element = f'<rect x="{x}" y="{y}" width="{width}" height="{height}" rx="{radius:.0f}"'
    element += f' fill="{fill}" stroke="{stroke}" stroke-width="{stroke_width}"/>'
    return element


def read_relationships(archive):
    path = 'ppt/slides/_rels/slide1.xml.rels'
    if path not in archive.namelist():
        return {}
    root = ET.fromstring(archive.read(path))
    return {
        rel.attrib['Id']: posixpath.normpath(posixpath.join('ppt/slides', rel.attrib['Target']))
        for rel in root.iter()
        if local_name(rel.tag) == 'Relationship' and rel.attrib.get('TargetMode') != 'External'
    }


def picture_svg(picture, relationships, archive):
    x, y, width, height = shape_bounds(picture, picture=True)
    if width <= 0 or height <= 0:
        return ''
    blip = next((element for element in picture.iter() if local_name(element.tag) == 'blip'), None)
    if blip is None:
        return ''
    target = relationships.get(blip.attrib.get(f'{{{NS["r"]}}}embed'))
    if not target or target not in archive.namelist():
        return ''
    extension = Path(target).suffix.lower()
    mime = mimetypes.types_map.get(extension, 'application/octet-stream')
    content = base64.b64encode(archive.read(target)).decode('ascii')
    return f'<image x="{x}" y="{y}" width="{width}" height="{height}" preserveAspectRatio="none" href="data:{mime};base64,{content}"/>'


def template_name(path):
    name = re.sub(r'^\d+-', '', path.stem)
    name = name.replace('_', ' ').replace('-', ' ')
    return ' '.join(word.capitalize() for word in name.split())


def build_template(path):
    slug = path.stem
    with zipfile.ZipFile(path) as archive:
        presentation = ET.fromstring(archive.read('ppt/presentation.xml'))
        slide_size = next(element for element in presentation.iter() if local_name(element.tag) == 'sldSz')
        width = parse_int(slide_size.attrib.get('cx'))
        height = parse_int(slide_size.attrib.get('cy'))
        slide = ET.fromstring(archive.read('ppt/slides/slide1.xml'))
        tree = next(element for element in slide.iter() if local_name(element.tag) == 'spTree')
        theme_colors, theme_fonts = theme_data(archive)
        relationships = read_relationships(archive)
        elements = []
        seen_fields = set()
        for element in list(tree):
            kind = local_name(element.tag)
            if kind == 'pic':
                elements.append(picture_svg(element, relationships, archive))
            elif kind == 'sp':
                elements.append(shape_svg(element, theme_colors))
                text = svg_text(element, *shape_bounds(element), theme_colors, theme_fonts, slug)
                elements.append(text)
                for field in re.findall(r'\{\{([a-zA-Z]+)\}\}', text):
                    seen_fields.add(field)

        footer = []
        center = width / 2
        if slug != 'Invitation_1_Flyer_Events_by_Bestify':
            if 'bride' not in seen_fields:
                footer.append(f'<text x="{center:.0f}" y="{height * 0.75:.0f}" text-anchor="middle" class="wednora-overlay">{{{{bride}}}}</text>')
            if 'groom' not in seen_fields:
                footer.append(f'<text x="{center:.0f}" y="{height * 0.79:.0f}" text-anchor="middle" class="wednora-overlay">{{{{groom}}}}</text>')
        if not (seen_fields & {'eventDate', 'year', 'day', 'month', 'weekday'}):
            footer.append(f'<text x="{center:.0f}" y="{height * 0.89:.0f}" text-anchor="middle" class="wednora-overlay">{{{{eventDate}}}}</text>')
        if 'eventTime' not in seen_fields:
            footer.append(f'<text x="{center:.0f}" y="{height * 0.925:.0f}" text-anchor="middle" class="wednora-overlay">{{{{eventTime}}}}</text>')
        if not (seen_fields & {'venue', 'address'}):
            footer.append(f'<text x="{center:.0f}" y="{height * 0.96:.0f}" text-anchor="middle" class="wednora-overlay">{{{{venue}}}}</text>')

        background_color = '#FFFFFF'
        svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="0 0 {width} {height}">'
            f'<rect x="0" y="0" width="{width}" height="{height}" fill="{background_color}"/>'
            '<style>.wednora-overlay{font-family:Georgia,serif;font-size:180000px;fill:#8B4E39}</style>'
            + ''.join(elements)
            + ''.join(footer)
            + '</svg>'
        )
    return {
        'slug': slug,
        'name': template_name(path),
        'sourceFile': path.name,
        'width': width,
        'height': height,
        'selectable': slug != 'Invitation_1_Flyer_Events_by_Bestify',
        'svg': svg,
    }


def main():
    parser = argparse.ArgumentParser(description='Convert Wednora PPTX invitations to editable SVG previews.')
    parser.add_argument('--source-dir', type=Path, default=Path(__file__).resolve().parents[2] / 'invitations')
    parser.add_argument('--output', type=Path, default=Path(__file__).resolve().parents[1] / 'src' / 'generated' / 'invitationTemplates.ts')
    args = parser.parse_args()
    files = sorted(args.source_dir.glob('*.pptx'), key=lambda item: item.name.lower())
    if len(files) != 31:
        raise SystemExit(f'Expected 31 PPTX invitations, found {len(files)} in {args.source_dir}')
    templates = [build_template(path) for path in files]
    args.output.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(templates, ensure_ascii=False, separators=(',', ':'))
    args.output.write_text(
        'export type InvitationTemplateAsset = { slug: string; name: string; sourceFile: string; width: number; height: number; selectable: boolean; svg: string };\n'
        f'export const invitationTemplates: InvitationTemplateAsset[] = {payload};\n',
        encoding='utf-8',
    )
    print(f'Generated {len(templates)} invitation previews at {args.output}')


if __name__ == '__main__':
    main()
