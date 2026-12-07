import { Link } from 'react-router-dom';
import StarRating from './StarRating.jsx';
import Latex from './Latex.jsx';
import Tags from './Tags.jsx';

export default function ProblemCard({ problem }) {
  return (
    <Link to={`/problems/${problem.id}`} className={`card problem-card ${problem.solved ? 'is-solved' : ''}`}>
      <div className="problem-title-row">
        <span className="problem-no">{problem.code}</span>
        {problem.title && <h2 className="problem-title">{problem.title}</h2>}
      </div>
      <div className="problem-head">
        <Tags tags={problem.tags} />
        <StarRating value={problem.difficulty} />
        {problem.solved && <span className="solved-tag">✓ 해결</span>}
      </div>
      <Latex className="problem-body">{problem.body}</Latex>
      <div className="problem-meta">
        <span>{problem.solverCount}명 해결</span>
      </div>
    </Link>
  );
}
