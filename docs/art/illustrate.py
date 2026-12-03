"""Draw original two-ink transport illustrations and hardware as scalable plates."""
from pathlib import Path

out = Path(__file__).resolve().parents[2] / 'public/office'
ink = '#263936'
ivory = '#f4e9cb'

def plate(name, width, height, drawing, stretch=False):
    aspect = 'none' if stretch else 'xMidYMid meet'
    (out / (name + '.svg')).write_text(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} {height}" preserveAspectRatio="{aspect}"><g stroke="{ink}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">{drawing}</g></svg>\n')

beds = {
 'standard': '<path fill="#afc590" d="M8 13h57v22H8z"/><path d="M13 17h46m-46 4h46m-46 4h46m-46 4h46" stroke="#6f8565"/>',
 'flatbed': '<path fill="#ad663d" d="M5 29h59v5H5z"/><path fill="#e9b972" d="M8 24h49v4H8zm6-5h45v4H14z"/><path d="M20 19v10m29-10v10"/>',
 'refrigerated': '<path fill="#d3e5dd" d="M6 12h55v22H6z"/><path fill="#99bdb7" d="M58 15h8v11h-8z"/><path d="M34 15v16m-7-12 14 8m0-8-14 8" stroke="#376f75"/>'
}
cab = '<path fill="#c98d49" d="M65 17h16l10 12 5 2v7H62V26z"/><path fill="#c4e2dd" d="M69 19h10l6 8H69z"/><path d="M70 30h4m15 2h4"/><path fill="#506160" d="M5 35h89v4H5z"/>'
wheels = ''.join(f'<circle cx="{x}" cy="38" r="6" fill="#29302b"/><circle cx="{x}" cy="38" r="2" fill="{ivory}" stroke="none"/>' for x in (18,32,81))
for name, bed in beds.items():
    plate('truck-'+name,100,47,bed+cab+wheels)
    ground = {'standard':'#efd499','flatbed':'#efb791','refrigerated':'#b8d9d3'}[name]
    plate('tag-'+name, 340,110, f'<path d="M23 3h311q4 0 4 5v95q0 5-5 5H22L2 85V26Z" fill="{ground}"/><path d="M24 7h306v94H26L8 83V28Z" stroke="#a18257" fill="none" stroke-dasharray="3 3"/><path d="M284 10h38m-30 4h30m-23 4h23" opacity=".4"/>',True)

plate('cargo-food',32,32,'<g fill="#b86840"><circle cx="10" cy="13" r="6"/><circle cx="21" cy="13" r="6"/></g><path fill="#719568" d="m12 9 4-7 3 5-5 3"/><path fill="#dab276" d="M2 14h28l-3 14H5z"/><path d="M6 19h20M7 24h18"/>')
plate('cargo-materials',32,32,'<path fill="#c4945b" d="m2 19 18-9 10 5-18 10zm0 0v5l10 6 18-10v-5l-18 10z"/><path fill="#edc991" d="m4 12 17-9 8 4-17 10zm0 0v5l8 4 17-9V7l-17 10z"/>')
plate('cargo-beams',32,32,'<path fill="#9aadb2" d="m2 13 18-10 10 4-18 10zm0 0v4l4 2v4l-4-2v4l10 5 18-10v-4l-5 2v-5l5-3V7L12 17z"/><path d="M12 17v4l-4-2v5l4 2v4" fill="none"/>')
plate('clip',120,25,'<path fill="#8d9791" d="M3 14q0-3 6-3h27l5-8h38l5 8h26q6 0 7 3v8H3Z"/><path fill="#cdd2c6" d="M11 13h98v4H11z"/><path d="M52 7h16" stroke="#465751"/>')
plate('spike',32,38,'<ellipse cx="16" cy="31" rx="13" ry="4" fill="#68503a"/><ellipse cx="15" cy="29" rx="12" ry="4" fill="#c29651"/><path d="m14 29 2-26 2 26z" fill="#f2e8ca"/><path d="m16 7-1 20" stroke="#eee9d5" stroke-width="1"/>')
plate('pin',24,27,'<path d="m10 23 6-11" stroke="#6c6758" stroke-width="3"/><path d="m9 13 3-6 8 3-4 7q-7 1-7-4" fill="#b84930"/><ellipse cx="16" cy="7" rx="6.8" ry="4.5" fill="#e88455"/><path d="m14 5 3-1" stroke="#f9d8a2"/>')
marks = {
 'supplier':'M3 21V12l7-5 7 5V6h4v17H3zm5-6v4h4v-4z',
 'depot':'M2 11 13 4l11 7v12H2zm6 1v9h10v-9z',
 'market':'M4 12h18v11H4zm-2-1 3-7h16l3 7-4 2-4-2-4 2-5-2-3 2z',
 'site':'M2 21 10 7l4 6 4-9 7 17z'
}
for name,path in marks.items():
    plate('mark-'+name,26,26,f'<path fill="#3f6254" fill-rule="evenodd" d="{path}"/>')
logos = {
 'quarry':'<path fill="#eee4ca" d="m3 29 11-16 4 5 6-13 13 24z"/><path d="m9 28 8-7 3 4 5-7 6 10" fill="none"/>',
 'westbank':'<path fill="#e3cf98" d="m3 23 17-13 17 13z"/><path d="M8 23v7m25-7v7M4 30h32M12 21l8-7 8 7" fill="none"/>',
 'fairhaven':'<path d="M20 31V10m0 12q-11 0-11-10 10 1 11 10zm0-4q0-10 11-11 0 9-11 11zm0-5q-6-6-2-11 6 5 2 11z" fill="#d3d99c"/>',
 'tideway':'<path fill="#b7d5d7" d="m20 4 2 16h10l-6 6H9l-6-6h14z"/><path d="M4 28q4 4 8 0 4 4 8 0 4 4 8 0 4 4 8 0" fill="none"/>'
}
for name,body in logos.items():
    plate('seal-'+name,40,36,body)
plate('clock',100,62,'<rect x="1" y="1" width="98" height="60" rx="6" fill="#66736a"/><path d="M7 6h86v48H7z" fill="#384942"/><path d="M10 11h80v40H10z" fill="#f0dfac"/><path d="M12 13h76" stroke="#aa8b5c"/><path d="M4 57h92" stroke="#94a18e"/><path d="M3 4h3m88 0h3" stroke="#e4dec4"/>',True)
plate('frame',120,33,'<rect x="1" y="1" width="118" height="31" rx="4" fill="#69716b"/><rect x="5" y="4" width="110" height="25" rx="2" fill="#202822"/><path d="M8 6h103" stroke="#090f0c"/><path d="M3 30h113" stroke="#a2a494"/>',True)
plate('hook',26,38,'<ellipse cx="10" cy="26" rx="7" ry="7" fill="#c59753"/><circle cx="10" cy="26" r="3" fill="#4b3b2d"/><path d="M9 24Q22 17 18 8q-4-9-9-3-3 5 2 9" fill="none" stroke="#39403a" stroke-width="5"/><path d="M9 23Q20 16 17 8q-3-7-7-3" fill="none" stroke="#ced1bc" stroke-width="2"/>')
