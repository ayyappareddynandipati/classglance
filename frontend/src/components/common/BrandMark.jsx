import React from 'react';

const BrandMark = ({ size = 20, color = '#1d4ed8' }) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
    >
        <path
            d="M4 8V5.5C4 4.67157 4.67157 4 5.5 4H8M16 4H18.5C19.3284 4 20 4.67157 20 5.5V8M20 16V18.5C20 19.3284 19.3284 20 18.5 20H16M8 20H5.5C4.67157 20 4 19.3284 4 18.5V16"
            stroke={color}
            strokeWidth="1.75"
            strokeLinecap="round"
        />
        <circle cx="9.5" cy="10.5" r="1" fill={color} />
        <circle cx="14.5" cy="10.5" r="1" fill={color} />
        <path
            d="M9.5 14.5C10.3 15.3 11.1 15.6 12 15.6C12.9 15.6 13.7 15.3 14.5 14.5"
            stroke={color}
            strokeWidth="1.5"
            strokeLinecap="round"
        />
    </svg>
);

export default BrandMark;
