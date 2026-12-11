'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import './app-navigation.scss';

const links = [
    { key: 'home', href: '/', label: 'Home' },
    { key: 'portfolio', href: '/portfolio', label: 'Portfolio' },
    { key: 'pricing', href: '/price', label: 'Pricing & Conditions' },
    { key: 'contact', href: '/contact', label: 'Contact' },
];

const AppNavigation = () => {
    const [menuOpen, setMenuOpen] = useState(false);
    const navigationRef = useRef<HTMLElement>(null);
    const toggleRef = useRef<HTMLButtonElement>(null);
    const pathname = usePathname();

    useEffect(() => setMenuOpen(false), [pathname]);

    useEffect(() => {
        if (!menuOpen) return;
        const navigation = navigationRef.current;
        if (!navigation) return;

        const siblings: { element: HTMLElement; inert: boolean }[] = [];
        let current: HTMLElement = navigation;
        while (current.parentElement) {
            for (const sibling of current.parentElement.children) {
                if (sibling !== current && sibling instanceof HTMLElement) {
                    siblings.push({ element: sibling, inert: sibling.inert });
                    sibling.inert = true;
                }
            }
            current = current.parentElement;
            if (current === document.body) break;
        }
        const controls = () => Array.from(navigation.querySelectorAll<HTMLElement>(
            '.navigation__list--open .navigation__link, .navigation__toggle',
        )).filter((element) => element.getClientRects().length > 0);
        controls()[0]?.focus();

        const handleEscape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                setMenuOpen(false);
            } else if (event.key === 'Tab') {
                const elements = controls();
                const first = elements[0];
                const last = elements[elements.length - 1];
                if (event.shiftKey && document.activeElement === first) {
                    event.preventDefault();
                    last?.focus();
                } else if (!event.shiftKey && document.activeElement === last) {
                    event.preventDefault();
                    first?.focus();
                }
            }
        };
        const containFocus = (event: FocusEvent) => {
            if (event.target instanceof Node && !navigation.contains(event.target)) controls()[0]?.focus();
        };

        window.addEventListener('keydown', handleEscape);
        document.addEventListener('focusin', containFocus);

        return () => {
            window.removeEventListener('keydown', handleEscape);
            document.removeEventListener('focusin', containFocus);
            for (const { element, inert } of siblings) element.inert = inert;
            if (toggleRef.current?.getClientRects().length) toggleRef.current.focus();
        };
    }, [menuOpen]);

    useEffect(() => {
        const mediaQuery = window.matchMedia('(min-width: 768px)');

        const handleBreakpointChange = (event: MediaQueryListEvent) => {
            if (event.matches) {
                setMenuOpen(false);
            }
        };

        mediaQuery.addEventListener('change', handleBreakpointChange);

        return () => {
            mediaQuery.removeEventListener('change', handleBreakpointChange);
        };
    }, []);

    const createLinks = (
        href: string,
        label: string,
        key: string,
        pathname: string,
    ) => {
        return (
            <li key={key} className="navigation__item">
                <Link
                    href={href}
                    className={`navigation__link ${pathname === href ? 'active' : ''}`}
                    aria-current={pathname === href ? 'page' : undefined}
                    onClick={() => setMenuOpen(false)}
                >
                    {label}
                </Link>
            </li>
        );
    };

    return (
        <nav ref={navigationRef} className="navigation" aria-label="Main navigation">
            <ul
                id="mobile-navigation"
                className={`navigation__list ${menuOpen ? 'navigation__list--open' : ''}`}
            >
                {links
                    .slice(0, 2)
                    .map((link) =>
                        createLinks(link.href, link.label, link.key, pathname),
                    )}
                <li className="brand">
                    <Link href={'/'} key={'logo'} className="brand__link">
                        <span className="brand__name">Viktoria Mokina</span>
                        <span className="brand__caption">photographer</span>
                    </Link>
                </li>
                {links
                    .slice(2)
                    .map((link) =>
                        createLinks(link.href, link.label, link.key, pathname),
                    )}
            </ul>

            <button
                ref={toggleRef}
                type="button"
                className="navigation__toggle"
                aria-label={menuOpen ? 'Close menu' : 'Open menu'}
                aria-expanded={menuOpen}
                aria-controls="mobile-navigation"
                onClick={() => setMenuOpen((prev) => !prev)}
            >
                {menuOpen ? <X size={24} /> : <Menu size={24} />}
            </button>
        </nav>
    );
};

export default AppNavigation;
