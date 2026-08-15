import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'ext-inline-flex ext-items-center ext-justify-center ext-gap-2 ext-whitespace-nowrap ext-rounded-md ext-text-sm ext-font-medium ext-transition-colors focus-visible:ext-outline-none focus-visible:ext-ring-1 focus-visible:ext-ring-ring disabled:ext-pointer-events-none disabled:ext-opacity-50 [&_svg]:ext-pointer-events-none [&_svg]:ext-size-4 [&_svg]:ext-shrink-0',
  {
    variants: {
      variant: {
        default:
          'ext-rounded-lg ext-bg-neutral-200 ext-font-semibold ext-text-neutral-950 hover:ext-bg-white focus-visible:ext-ring-2 focus-visible:ext-ring-neutral-400 disabled:ext-bg-neutral-800 disabled:ext-text-neutral-500 disabled:ext-opacity-100',
        destructive: 'ext-bg-destructive ext-text-destructive-foreground ext-shadow-sm hover:ext-bg-destructive/90',
        outline:
          'ext-rounded-lg ext-border ext-border-neutral-800 ext-bg-neutral-900 ext-font-medium ext-text-neutral-200 hover:ext-bg-neutral-800 focus-visible:ext-ring-2 focus-visible:ext-ring-neutral-500',
        secondary: 'ext-bg-secondary ext-text-secondary-foreground ext-shadow-sm hover:ext-bg-secondary/80',
        ghost: 'hover:ext-bg-accent hover:ext-text-accent-foreground',
        link: 'ext-text-primary ext-underline-offset-4 hover:ext-underline',
      },
      size: {
        default: 'ext-h-9 ext-px-4 ext-py-2',
        sm: 'ext-h-8 ext-rounded-md ext-px-3 ext-text-xs',
        xs: 'ext-h-6 ext-rounded-md ext-px-2 ext-text-xs',
        lg: 'ext-h-10 ext-rounded-md ext-px-8',
        icon: 'ext-h-9 ext-w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'button';
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = 'Button';

export { Button, buttonVariants };
