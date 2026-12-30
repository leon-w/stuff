/** The circuit board in the background. */
export function Board() {
    return (
        <svg className="board" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
            <path
                d="M1440 60H1290L1180 -50M1440 84H1280L1146 -50M1440 108H1270L1112 -50
                   M700 900V850L760 790H1010L1060 840V900M724 900V860L770 814H1000L1036 850V900
                   M1440 640H1400L1340 700V900M1440 674H1414L1364 724V900M1440 708H1428L1388 748V900
                   M0 700H20L60 740V900M0 734H6L36 764V900M0 240L30 270V560M560 -10V20L600 60H760"
            />
            <g>
                <circle cx="30" cy="560" r="7" />
                <circle cx="760" cy="60" r="7" />
                <circle cx="1250" cy="830" r="7" />
                <circle cx="1210" cy="830" r="7" />
                <circle cx="1170" cy="830" r="7" />
            </g>
        </svg>
    );
}
