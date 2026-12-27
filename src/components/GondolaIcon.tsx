import SvgIcon, { type SvgIconProps } from '@mui/material/SvgIcon';

export function GondolaIcon(props: SvgIconProps) {
  return (
    <SvgIcon data-testid="GondolaIcon" {...props}>
      <path d="M2.5 7.5 21.5 2.5M12 5v5m-4 0h8a3 3 0 0 1 3 2.5l1 4.5a2.5 2.5 0 0 1-2.5 3h-11A2.5 2.5 0 0 1 4 17l1-4.5A3 3 0 0 1 8 10Zm-3.75 6h15.5M12 10v6"
        fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </SvgIcon>
  );
}
