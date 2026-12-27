import type { ComponentProps } from 'react';
import { Link } from '@/lib/router-compat';
import { cn } from '@/lib/utils';
import type { Button } from './Button';
import styles from './ui.module.css';

type ButtonLinkProps = ComponentProps<typeof Link> & {
  variant?: ComponentProps<typeof Button>['variant'];
};

// Navigation has a single focus target and retains native link behaviour.
export function ButtonLink({ variant = 'primary', className, ...props }: ButtonLinkProps) {
  return <Link {...props} className={cn(styles.button, styles[variant], className)} />;
}
