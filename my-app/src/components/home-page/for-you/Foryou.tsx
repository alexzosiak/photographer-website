import Image from "next/image";
import Vika from '../../../../public/contact/201.jpg';
import './foryou.scss';

const ForYou = () => {
    return (
        <section className="foryou">
            <div className="foryou__container">
                <div className="foryou__content">
                    <h2 className="foryou__content-title">My Wedding Photography Is For You If...</h2>
                    <ul className="foryou__content-list">
                        <li className="foryou__content-item">You want natural, candid wedding photographs — no stiff poses or heavy over-editing.</li>
                        <li className="foryou__content-item">You care more about how your day felt than staging every minute for the camera.</li>
                        <li className="foryou__content-item">You want a photographer who guides you gently, fixes the little details, and keeps things relaxed.</li>
                        <li className="foryou__content-item">You value genuine laughter, happy tears, and real moments with the people you love most.</li>
                        <li className="foryou__content-item">You dream of timeless photographs that bring back every emotion years from now.</li>
                    </ul>
                </div>
                <div className="foryou__photo">
                    <Image src={Vika} alt="Fox" className="foryou__img" sizes="(max-width: 428px) calc(100vw - 82px), (max-width: 767px) 346px, (max-width: 1023px) 34vw, 346px"/>
                </div>
            </div>
        </section>
    );
};

export default ForYou;
