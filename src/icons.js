import info from 'lucide-static/icons/info.svg?raw';
import snowflake from 'lucide-static/icons/snowflake.svg?raw';
import anchor from 'lucide-static/icons/anchor.svg?raw';
import arrowRight from 'lucide-static/icons/arrow-right.svg?raw';
import arrowUpRight from 'lucide-static/icons/arrow-up-right.svg?raw';
import boxes from 'lucide-static/icons/boxes.svg?raw';
import building2 from 'lucide-static/icons/building-2.svg?raw';
import calendarDays from 'lucide-static/icons/calendar-days.svg?raw';
import chartNoAxesCombined from 'lucide-static/icons/chart-no-axes-combined.svg?raw';
import check from 'lucide-static/icons/check.svg?raw';
import chevronRight from 'lucide-static/icons/chevron-right.svg?raw';
import circleAlert from 'lucide-static/icons/circle-alert.svg?raw';
import clipboardList from 'lucide-static/icons/clipboard-list.svg?raw';
import clock3 from 'lucide-static/icons/clock-3.svg?raw';
import cloudRain from 'lucide-static/icons/cloud-rain.svg?raw';
import cloudSun from 'lucide-static/icons/cloud-sun.svg?raw';
import coins from 'lucide-static/icons/coins.svg?raw';
import eye from 'lucide-static/icons/eye.svg?raw';
import factory from 'lucide-static/icons/factory.svg?raw';
import fuel from 'lucide-static/icons/fuel.svg?raw';
import gauge from 'lucide-static/icons/gauge.svg?raw';
import mapPin from 'lucide-static/icons/map-pin.svg?raw';
import minus from 'lucide-static/icons/minus.svg?raw';
import network from 'lucide-static/icons/network.svg?raw';
import notebookPen from 'lucide-static/icons/notebook-pen.svg?raw';
import packageIcon from 'lucide-static/icons/package.svg?raw';
import packageCheck from 'lucide-static/icons/package-check.svg?raw';
import pause from 'lucide-static/icons/pause.svg?raw';
import pin from 'lucide-static/icons/pin.svg?raw';
import play from 'lucide-static/icons/play.svg?raw';
import plus from 'lucide-static/icons/plus.svg?raw';
import route from 'lucide-static/icons/route.svg?raw';
import shieldCheck from 'lucide-static/icons/shield-check.svg?raw';
import skipForward from 'lucide-static/icons/skip-forward.svg?raw';
import store from 'lucide-static/icons/store.svg?raw';
import sun from 'lucide-static/icons/sun.svg?raw';
import thermometer from 'lucide-static/icons/thermometer.svg?raw';
import trainFront from 'lucide-static/icons/train-front.svg?raw';
import truck from 'lucide-static/icons/truck.svg?raw';
import warehouse from 'lucide-static/icons/warehouse.svg?raw';
import wheat from 'lucide-static/icons/wheat.svg?raw';
import wrench from 'lucide-static/icons/wrench.svg?raw';
import x from 'lucide-static/icons/x.svg?raw';

// Side view of an open-deck truck; the enclosed truck icon denotes a standard body.
const flatbed = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 14h13V7h4l3 5v5h-2M2 14v3h2m4 0h8"/><circle cx="6" cy="17" r="2"/><circle cx="18" cy="17" r="2"/></svg>';
const beam = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16v3h-6v10h6v3H4v-3h6V7H4z"/></svg>';

const icons = { info, snowflake, flatbed, beam,
  'anchor': anchor,
  'arrow-right': arrowRight,
  'arrow-up-right': arrowUpRight,
  'boxes': boxes,
  'building-2': building2,
  'calendar-days': calendarDays,
  'chart-no-axes-combined': chartNoAxesCombined,
  'check': check,
  'chevron-right': chevronRight,
  'circle-alert': circleAlert,
  'clipboard-list': clipboardList,
  'clock-3': clock3,
  'cloud-rain': cloudRain,
  'cloud-sun': cloudSun,
  'coins': coins,
  'eye': eye,
  'factory': factory,
  'fuel': fuel,
  'gauge': gauge,
  'map-pin': mapPin,
  pin,
  'minus': minus,
  'network': network,
  'notebook-pen': notebookPen,
  'package': packageIcon,
  'package-check': packageCheck,
  'pause': pause,
  'play': play,
  'plus': plus,
  'route': route,
  'shield-check': shieldCheck,
  'skip-forward': skipForward,
  'store': store,
  'sun': sun,
  'thermometer': thermometer,
  'train-front': trainFront,
  'truck': truck,
  'warehouse': warehouse,
  'wheat': wheat,
  'wrench': wrench,
  'x': x,
};

export function icon(name) {
  return (icons[name] ?? icons.package).replace('<svg', '<svg aria-hidden="true" focusable="false"');
}
