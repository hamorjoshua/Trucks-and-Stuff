"""Draw original two-ink transport illustrations and hardware as scalable plates."""
from pathlib import Path

out = Path(__file__).resolve().parents[2] / 'public/office'
ink = '#263936'
ivory = '#f4e9cb'

def plate(name, width, height, drawing, stretch=False):
    aspect = 'none' if stretch else 'xMidYMid meet'
    (out / (name + '.svg')).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" preserveAspectRatio="{aspect}"><g stroke="{ink}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">{drawing}</g></svg>\n')

for name in ('standard','flatbed','refrigerated'):
    ground = {'standard':'#efd499','flatbed':'#efb791','refrigerated':'#b8d9d3'}[name]
    plate('tag-'+name, 340,110, f'<path d="M23 3h311q4 0 4 5v95q0 5-5 5H22L2 85V26Z" fill="{ground}"/><path d="M24 7h306v94H26L8 83V28Z" stroke="#a18257" fill="none" stroke-dasharray="3 3"/><path d="M284 10h38m-30 4h30m-23 4h23" opacity=".4"/>',True)

plate('clip',120,25,'<path fill="#8d9791" d="M3 14q0-3 6-3h27l5-8h38l5 8h26q6 0 7 3v8H3Z"/><path fill="#cdd2c6" d="M11 13h98v4H11z"/><path d="M52 7h16" stroke="#465751"/>')
plate('spike',32,38,'<ellipse cx="16" cy="31" rx="13" ry="4" fill="#68503a"/><ellipse cx="15" cy="29" rx="12" ry="4" fill="#c29651"/><path d="m14 29 2-26 2 26z" fill="#f2e8ca"/><path d="m16 7-1 20" stroke="#eee9d5" stroke-width="1"/>')
plate('pin',24,27,'<path d="m10 23 6-11" stroke="#6c6758" stroke-width="3"/><path d="m9 13 3-6 8 3-4 7q-7 1-7-4" fill="#b84930"/><ellipse cx="16" cy="7" rx="6.8" ry="4.5" fill="#e88455"/><path d="m14 5 3-1" stroke="#f9d8a2"/>')
plate('frame',120,33,'<rect x="1" y="1" width="118" height="31" rx="4" fill="#69716b"/><rect x="5" y="4" width="110" height="25" rx="2" fill="#202822"/><path d="M8 6h103" stroke="#090f0c"/><path d="M3 30h113" stroke="#a2a494"/>',True)
plate('hook',28,56,'''<defs><linearGradient id="wire" x2=".9" y2="1" gradientUnits="objectBoundingBox"><stop stop-color="#f5ebc8"/><stop offset=".28" stop-color="#b3aca0"/><stop offset=".53" stop-color="#5d6058"/><stop offset=".82" stop-color="#cfc6ae"/><stop offset="1" stop-color="#74705e"/></linearGradient></defs>
<ellipse cx="12" cy="7" rx="5" ry="4.2" fill="#413421" stroke="#b19770"/>
<ellipse cx="12" cy="44" rx="8" ry="7" fill="#c59753"/><ellipse cx="12" cy="44" rx="4" ry="3.5" fill="#4b3b2d"/>
<path d="M12 7q7 0 7 8l-1 20q-1 10-6 9" fill="none" stroke="#4c493e" stroke-width="5.5"/>
<path d="M12 7q7 0 7 8l-1 20q-1 10-6 9" fill="none" stroke="url(#wire)" stroke-width="3.8"/>
<path d="M13 6q4 0 5 5m-2 25q-1 5-3 6" fill="none" stroke="#f8f0d6" stroke-width="1"/>''')
