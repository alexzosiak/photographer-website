import '@/scss/divider.scss';

const SectionDivider = ({ className = '' }: { className?: string }) => {
    return (
        <div className={`section-divider ${className}`} aria-hidden="true">
            <div className="ornament-divider">
                <span className="ornament-divider__diamond" />
            </div>
        </div>
    );
};

export default SectionDivider
