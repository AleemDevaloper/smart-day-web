import { Icon } from "../components/Icon";
import { MainHeading } from "../components/ui";

export default function Contact() {
  return (
    <>
      <MainHeading heading="Contact Us" />
      <div className="scroll">
        <article className="panel">
          <h2>Get in Touch</h2>
          <p className="muted center">Have questions, feedback, or need support? Wed love to hear from you!</p>
          <a className="contact-row" href="mailto:techshinners@gmail.com">
            <Icon name="mail" size={24} />
            <span>
              <small>Email</small>
              techshinners@gmail.com
            </span>
          </a>
          <a className="contact-row" href="tel:+923224752036">
            <Icon name="call" size={24} />
            <span>
              <small>Phone</small>
              +92 322 4752036
            </span>
          </a>
          <a className="contact-row" href="https://aleemdevaloper.github.io/tech-shinners.github.io/" target="_blank" rel="noreferrer">
            <Icon name="globe" size={24} />
            <span>
              <small>Website</small>
              www.techshinners.com
            </span>
          </a>
        </article>

        <article className="panel center-panel">
          <h2>Follow Us</h2>
          <div className="socials">
            <span><Icon name="facebook" size={28} /></span>
            <span><Icon name="twitter" size={28} /></span>
            <span><Icon name="instagram" size={28} /></span>
            <span><Icon name="linkedin" size={28} /></span>
          </div>
        </article>

        <article className="panel center-panel">
          <h2>About Smart Day</h2>
          <p>
            Smart Day is your AI-powered personal trainer for task management. We help you organize your daily tasks,
            set timelines, and achieve your goals efficiently.
          </p>
          <p className="version">Version 1.0.0</p>
        </article>
      </div>
    </>
  );
}
