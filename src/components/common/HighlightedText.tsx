import React from 'react';
import { getHighlightSegments } from '../../utils/searchHighlight';

interface HighlightedTextProps {
  text: string;
  terms: string[];
  markClassName?: string;
}

export const HighlightedText: React.FC<HighlightedTextProps> = ({
  text,
  terms,
  markClassName = 'bg-white text-black font-semibold rounded-[3px] px-[2px] py-[0.5px]',
}) => {
  const segments = getHighlightSegments(text, terms);

  if (segments.length === 0) return null;

  return (
    <>
      {segments.map((segment, index) =>
        segment.matched ? (
          <mark key={index} className={markClassName}>
            {segment.text}
          </mark>
        ) : (
          <React.Fragment key={index}>{segment.text}</React.Fragment>
        )
      )}
    </>
  );
};
