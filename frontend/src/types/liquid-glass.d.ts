import React from "react";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "liquid-glass": React.DetailedHTMLProps<
        React.HTMLAttributes<HTMLElement> & {
          backdrop?: string;
          dim?: string | number;
        },
        HTMLElement
      >;
    }
  }

  interface HTMLAttributes<T> {
    glass?: boolean | string;
  }
}