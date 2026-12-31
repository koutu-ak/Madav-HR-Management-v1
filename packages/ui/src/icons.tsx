// The theme's glyphs: lucide's line icons, each imported by itself, so that no other one reaches the page.
// Their licence, ISC and for some of them MIT, stands beside this file: icons.LICENSE.txt.
import type { LucideIcon } from 'lucide-react';
import ChartColumn from 'lucide-react/icons/chart-column';
import CircleCheck from 'lucide-react/icons/circle-check';
import CircleQuestionMark from 'lucide-react/icons/circle-question-mark';
import CircleX from 'lucide-react/icons/circle-x';
import FileUp from 'lucide-react/icons/file-up';
import House from 'lucide-react/icons/house';
import Menu from 'lucide-react/icons/menu';
import Moon from 'lucide-react/icons/moon';
import SlidersHorizontal from 'lucide-react/icons/sliders-horizontal';
import Sun from 'lucide-react/icons/sun';
import TriangleAlert from 'lucide-react/icons/triangle-alert';
import UserPlus from 'lucide-react/icons/user-plus';
import UserSearch from 'lucide-react/icons/user-search';
import Users from 'lucide-react/icons/users';
import X from 'lucide-react/icons/x';

export type Icon = LucideIcon;
export const icons = { ChartColumn, CircleCheck, CircleQuestionMark, CircleX, FileUp, House, Menu, Moon, SlidersHorizontal, Sun, TriangleAlert, UserPlus, UserSearch, Users, X };

/** A glyph, at the theme's one size and in the ink of its line. The words beside it say what it means. */
export function Ic({ of: Glyph }: { of: Icon }) {
  return <Glyph className="ic" aria-hidden="true" />;
}
